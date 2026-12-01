import { instantiate, Node, NodePool, Prefab } from 'cc';

/**
 * Cocos 节点对象池。
 *
 * 调用示例：`const node = pool.acquire(enemyPrefab); pool.release(node);`
 * 性能说明：复用节点可避免战斗循环中的实例化和销毁抖动；`prewarm` 应在场景切换期完成。
 * 注意事项：放入池前会关闭节点并解除父节点，释放后不得继续持有该节点引用。
 */
export class CocosNodePool {
    private readonly pool = new NodePool();

    public constructor(
        private readonly parent: Node,
        private readonly capacity: number,
    ) {}

    public acquire(prefabOrFactory: Prefab | (() => Node)): Node {
        let node = this.pool.get();
        if (node === null) {
            node =
                typeof prefabOrFactory === 'function'
                    ? prefabOrFactory()
                    : instantiate(prefabOrFactory);
        }

        node.active = true;
        this.parent.addChild(node);
        return node;
    }

    public release(node: Node): void {
        node.removeFromParent();
        node.active = false;
        this.pool.put(node);
    }

    public prewarm(prefab: Prefab, count: number): void {
        const target = Math.min(Math.max(0, count), this.capacity);
        for (let index = this.pool.size(); index < target; index += 1) {
            const node = instantiate(prefab);
            node.active = false;
            this.pool.put(node);
        }
    }

    public get available(): number {
        return this.pool.size();
    }

    public clear(): void {
        this.pool.clear();
    }
}
