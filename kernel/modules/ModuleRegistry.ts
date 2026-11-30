import { DomainError } from '../contracts/DomainError';
import type { GameModule } from '../contracts/GameModule';
import type { ModuleContext } from '../contracts/ModuleContext';
import { fail, isFailure, succeed } from '../contracts/OperationResult';
import type { OperationResult } from '../contracts/OperationResult';

import type { ModuleDefinition, ModuleState } from './ModuleDefinition';

export class ModuleRegistry {
    private readonly definitions = new Map<string, ModuleDefinition>();
    private readonly registrationOrder: string[] = [];
    private readonly modules = new Map<string, GameModule>();
    private readonly states = new Map<string, ModuleState>();
    private orderedIds: string[] = [];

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

    public async startAll(context: ModuleContext): Promise<OperationResult<void>> {
        const orderResult = this.topologicalSort();
        if (isFailure(orderResult)) {
            return orderResult;
        }

        this.orderedIds = orderResult.value;
        const installed: string[] = [];

        try {
            for (const id of this.orderedIds) {
                const definition = this.requireDefinition(id);
                const module = definition.create();
                this.modules.set(id, module);
                installed.push(id);
                await module.install(context);
                this.states.set(id, 'Installed');
            }

            const started: string[] = [];
            try {
                for (const id of this.orderedIds) {
                    const module = this.requireModule(id);
                    await module.start();
                    this.states.set(id, 'Started');
                    started.push(id);
                }
            } catch (error: unknown) {
                await this.stopAndDispose(started);
                await this.disposeModules(installed);
                return failureFrom(error, 'module-start-error');
            }

            return succeed(undefined);
        } catch (error: unknown) {
            await this.disposeModules(installed);
            return failureFrom(error, 'module-install-error');
        }
    }

    public async stopAll(): Promise<OperationResult<void>> {
        const reversed = [...this.orderedIds].reverse();

        try {
            for (const id of reversed) {
                if (this.states.get(id) !== 'Started') {
                    continue;
                }

                await this.requireModule(id).stop();
                this.states.set(id, 'Stopped');
            }

            return succeed(undefined);
        } catch (error: unknown) {
            return failureFrom(error, 'module-stop-error');
        }
    }

    public async disposeAll(): Promise<OperationResult<void>> {
        const reversed = [...this.orderedIds].reverse();

        try {
            for (const id of reversed) {
                const state = this.states.get(id);
                const module = this.modules.get(id);
                if (module === undefined || state === 'Disposed') {
                    continue;
                }

                if (state === 'Started') {
                    await module.stop();
                    this.states.set(id, 'Stopped');
                }

                if (this.states.get(id) === 'Installed' || this.states.get(id) === 'Stopped') {
                    await module.dispose();
                    this.states.set(id, 'Disposed');
                }
            }

            return succeed(undefined);
        } catch (error: unknown) {
            return failureFrom(error, 'module-dispose-error');
        }
    }

    public getState(id: string): ModuleState | null {
        return this.states.get(id) ?? null;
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

    private async stopAndDispose(ids: string[]): Promise<void> {
        for (const id of [...ids].reverse()) {
            try {
                await this.requireModule(id).stop();
                this.states.set(id, 'Stopped');
            } catch {
                // 继续执行回滚，确保其他模块有机会释放。
            }
        }
    }

    private async disposeModules(ids: string[]): Promise<void> {
        for (const id of [...ids].reverse()) {
            try {
                const module = this.requireModule(id);
                const state = this.states.get(id);
                if (state === 'Started') {
                    await module.stop();
                }
                await module.dispose();
                this.states.set(id, 'Disposed');
            } catch {
                // 回滚阶段聚合优先级低于继续释放其他模块。
            }
        }
    }
}

function failureFrom(error: unknown, code: string): OperationResult<never> {
    if (error instanceof DomainError) {
        return fail(error);
    }

    const message = error instanceof Error ? error.message : '未知错误';
    return fail(new DomainError(message, code));
}
