import { DomainError } from '../contracts/DomainError';
import type { GameModule } from '../contracts/GameModule';
import type { ModuleContext } from '../contracts/ModuleContext';
import { fail, isFailure, succeed } from '../contracts/OperationResult';
import type { OperationResult } from '../contracts/OperationResult';

import type { ModuleDefinition, ModuleState } from './ModuleDefinition';

type LifecycleAction = 'start' | 'stop' | 'dispose';

export class ModuleRegistry {
    private readonly definitions = new Map<string, ModuleDefinition>();
    private readonly registrationOrder: string[] = [];
    private readonly modules = new Map<string, GameModule>();
    private readonly states = new Map<string, ModuleState>();
    private readonly pendingDisposals = new Set<string>();
    private orderedIds: string[] = [];
    private pendingAction:
        | { readonly action: LifecycleAction; readonly result: Promise<OperationResult<void>> }
        | undefined;

    public register(definition: ModuleDefinition): OperationResult<void> {
        const { id } = definition.manifest;
        if (id.trim().length === 0) {
            return fail(new DomainError('模块 ID 不能为空', 'invalid-module-id'));
        }

        if (this.definitions.has(id)) {
            return fail(new DomainError(`模块重复注册：${id}`, 'duplicate-module'));
        }

        this.definitions.set(id, definition);
        this.registrationOrder.push(id);
        this.states.set(id, 'Created');
        return succeed(undefined);
    }

    public startAll(context: ModuleContext): Promise<OperationResult<void>> {
        return this.runLifecycle('start', () => this.startModules(context));
    }

    public stopAll(): Promise<OperationResult<void>> {
        return this.runLifecycle('stop', () => this.stopModules(this.orderedIds));
    }

    public disposeAll(): Promise<OperationResult<void>> {
        return this.runLifecycle('dispose', () => this.disposeModules(this.orderedIds, true));
    }

    public getState(id: string): ModuleState | null {
        return this.states.get(id) ?? null;
    }

    private runLifecycle(
        action: LifecycleAction,
        run: () => Promise<OperationResult<void>>,
    ): Promise<OperationResult<void>> {
        const pending = this.pendingAction;
        if (pending?.action === action) {
            return pending.result;
        }

        const result = (pending?.result ?? Promise.resolve()).then(run, run);
        this.pendingAction = { action, result };
        const clearPending = (): void => {
            if (this.pendingAction?.result === result) {
                this.pendingAction = undefined;
            }
        };
        void result.then(clearPending, clearPending);
        return result;
    }

    private async startModules(context: ModuleContext): Promise<OperationResult<void>> {
        const orderResult = this.topologicalSort();
        if (isFailure(orderResult)) {
            return orderResult;
        }

        this.orderedIds = orderResult.value;
        if (this.pendingDisposals.size > 0) {
            const pendingIds = this.orderedIds.filter((id) => this.pendingDisposals.has(id));
            const cleanup = await this.disposeModules(pendingIds, true);
            if (isFailure(cleanup)) {
                return cleanup;
            }
        }

        const rollbackIds = new Set<string>();
        try {
            for (const id of this.orderedIds) {
                if (this.modules.has(id)) {
                    continue;
                }
                const definition = this.requireDefinition(id);
                const module = definition.create();
                this.modules.set(id, module);
                this.states.set(id, 'Created');
                rollbackIds.add(id);
                await module.install(context);
                this.states.set(id, 'Installed');
            }
        } catch (error: unknown) {
            await this.disposeModules(Array.from(rollbackIds), false);
            return failureFrom(error, 'module-install-error');
        }

        const started: string[] = [];
        try {
            for (const id of this.orderedIds) {
                if (this.states.get(id) === 'Started') {
                    continue;
                }
                rollbackIds.add(id);
                await this.requireModule(id).start();
                this.states.set(id, 'Started');
                started.push(id);
            }
            return succeed(undefined);
        } catch (error: unknown) {
            await this.stopModules(started);
            await this.disposeModules(
                this.orderedIds.filter((id) => rollbackIds.has(id)),
                false,
            );
            return failureFrom(error, 'module-start-error');
        }
    }

    private topologicalSort(): OperationResult<string[]> {
        const result: string[] = [];
        const visiting = new Set<string>();
        const visited = new Set<string>();

        const visit = (id: string): void => {
            if (visited.has(id)) {
                return;
            }

            if (visiting.has(id)) {
                throw new DomainError(`模块依赖循环：${id}`, 'module-dependency-cycle');
            }

            const definition = this.definitions.get(id);
            if (definition === undefined) {
                throw new DomainError(`缺失模块依赖：${id}`, 'missing-module-dependency');
            }

            visiting.add(id);
            for (const dependency of definition.manifest.dependencies) {
                visit(dependency);
            }
            visiting.delete(id);
            visited.add(id);
            result.push(id);
        };

        try {
            for (const id of this.registrationOrder) {
                visit(id);
            }

            return succeed(result);
        } catch (error: unknown) {
            return failureFrom(error, 'module-dependency-error');
        }
    }

    private requireDefinition(id: string): ModuleDefinition {
        const definition = this.definitions.get(id);
        if (definition === undefined) {
            throw new DomainError(`模块定义不存在：${id}`, 'missing-module-definition');
        }

        return definition;
    }

    private requireModule(id: string): GameModule {
        const module = this.modules.get(id);
        if (module === undefined) {
            throw new DomainError(`模块实例不存在：${id}`, 'missing-module-instance');
        }

        return module;
    }

    private async stopModules(ids: readonly string[]): Promise<OperationResult<void>> {
        let result: OperationResult<void> = succeed(undefined);
        for (const id of [...ids].reverse()) {
            try {
                await this.stopModule(id);
            } catch (error: unknown) {
                if (result.ok) {
                    result = failureFrom(error, 'module-stop-error');
                }
            }
        }
        return result;
    }

    private async stopModule(id: string): Promise<void> {
        if (this.states.get(id) === 'Started') {
            await this.requireModule(id).stop();
            this.states.set(id, 'Stopped');
        }
    }

    private async disposeModules(
        ids: readonly string[],
        stopBeforeDispose: boolean,
    ): Promise<OperationResult<void>> {
        let result: OperationResult<void> = succeed(undefined);
        for (const id of [...ids].reverse()) {
            const module = this.modules.get(id);
            if (module === undefined) {
                continue;
            }
            if (stopBeforeDispose) {
                try {
                    await this.stopModule(id);
                } catch (error: unknown) {
                    if (result.ok) {
                        result = failureFrom(error, 'module-dispose-error');
                    }
                }
            }
            try {
                await module.dispose();
                this.modules.delete(id);
                this.pendingDisposals.delete(id);
                this.states.set(id, 'Disposed');
            } catch (error: unknown) {
                this.pendingDisposals.add(id);
                if (result.ok) {
                    result = failureFrom(error, 'module-dispose-error');
                }
            }
        }
        return result;
    }
}

function failureFrom(error: unknown, code: string): OperationResult<never> {
    if (error instanceof DomainError) {
        return fail(error);
    }

    const message = error instanceof Error ? error.message : '未知错误';
    return fail(new DomainError(message, code));
}
