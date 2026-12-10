import { DomainError, PoolLedger } from '@framework/kernel';
import type { PoolStats } from '@framework/kernel';
import { instantiate, Node, NodePool, Prefab } from 'cc';

/**
 * Cocos 节点对象池。
 *
 * 调用示例：`const node = pool.acquire(enemyPrefab); pool.release(node);`
 * 性能说明：复用节点可避免战斗循环中的实例化和销毁抖动；`prewarm` 应在场景切换期完成。
 * 注意事项：放入池前会关闭节点并解除父节点，释放后不得继续持有该节点引用。
 */
export class CocosNodePool {
    private readonly pools = new Map<string, NodePool>();
    private readonly activePoolKeys = new Map<Node, string>();
    private readonly ledger: PoolLedger<Node>;

    public constructor(
        private readonly parent: Node,
        private readonly capacity: number,
    ) {
        this.ledger = new PoolLedger(capacity);
    }

    public acquire(prefabOrFactory: Prefab | (() => Node), key = 'default'): Node {
        const pool = this.getPool(key);
        let node = pool.get();
        if (node === null) {
            if (!this.ledger.canCreate) {
                throw new DomainError('Node pool capacity exhausted', 'pool-exhausted');
            }
            node =
                typeof prefabOrFactory === 'function'
                    ? prefabOrFactory()
                    : instantiate(prefabOrFactory);
            this.ledger.recordCreated(node);
        } else {
            this.ledger.recordReused(node);
        }

        this.activePoolKeys.set(node, key);
        node.active = true;
        this.parent.addChild(node);
        return node;
    }

    public release(node: Node): void {
        const key = this.activePoolKeys.get(node);
        if (key === undefined) {
            throw new DomainError('Node does not belong to this pool', 'invalid-node-pool-release');
        }
        this.ledger.release(node);
        this.activePoolKeys.delete(node);
        node.removeFromParent();
        node.active = false;
        this.getPool(key).put(node);
    }

    public prewarm(prefab: Prefab, count: number, key = 'default'): void {
        const target = Math.min(Math.max(0, count), this.capacity);
        const pool = this.getPool(key);
        for (let index = pool.size(); index < target; index += 1) {
            if (this.ledger.created >= this.capacity) {
                break;
            }
            this.ledger.recordPrewarm();
            const node = instantiate(prefab);
            node.active = false;
            pool.put(node);
        }
    }

    public get available(): number {
        let available = 0;
        for (const pool of this.pools.values()) {
            available += pool.size();
        }
        return available;
    }

    public getStats(): PoolStats {
        return this.ledger.getStats(this.available);
    }

    public clear(): void {
        for (const node of this.activePoolKeys.keys()) {
            node.destroy();
        }
        this.activePoolKeys.clear();
        for (const pool of this.pools.values()) {
            pool.clear();
        }
        this.pools.clear();
        this.ledger.clear();
    }

    private getPool(key: string): NodePool {
        const existing = this.pools.get(key);
        if (existing !== undefined) {
            return existing;
        }
        const pool = new NodePool();
        this.pools.set(key, pool);
        return pool;
    }
}
