# Cocos Game Framework Runtime

Cocos Creator 3.8.x 的可复用 TypeScript 运行时、通用模块和平台适配器。仓库通过 Git submodule 接入游戏项目。

## 项目目标

- 将不依赖平台的游戏基础设施沉淀为稳定 Kernel。
- 将通用 UI、存档、输入、本地化、任务、规则等能力拆成可插拔模块。
- 将 Creator 和微信 API 隔离在适配器层。
- 通过严格类型、结果类型和统一验证减少跨项目重复实现。

框架业务代码不得直接依赖 Creator 节点、DOM、Node.js API 或 `wx` 全局对象。

## 仓库结构

```text
framework/
├─ kernel/
│  ├─ async/
│  ├─ config/
│  ├─ contracts/
│  ├─ events/
│  ├─ modules/
│  ├─ pooling/
│  ├─ random/
│  ├─ save/
│  └─ scheduling/
├─ modules/
│  ├─ app-lifecycle/
│  ├─ audio/
│  ├─ guide/
│  ├─ input/
│  ├─ localization/
│  ├─ quest/
│  ├─ reddot/
│  ├─ reward/
│  ├─ rules/
│  ├─ settings/
│  ├─ ui-flow/
│  └─ user-asset/
├─ adapters/
│  ├─ cocos/
│  └─ platform/
│     ├─ web/
│     ├─ wechat/
│     └─ bytedance/
├─ public/
└─ package.json
```

## Kernel

| 子系统       | 职责                                                                          |
| ------------ | ----------------------------------------------------------------------------- |
| `config`     | 只读配置表、主键索引和配置仓库                                                |
| `async`      | `AsyncTaskManager`、`CancelToken`、`CancelSource`                             |
| `contracts`  | `GameModule`、`ModuleContext`、`OperationResult`、`DomainError`、`Disposable` |
| `events`     | 强类型事件订阅、优先级、递归保护和帧末刷新                                    |
| `modules`    | 模块注册、拓扑排序、启动、停止和失败回滚                                      |
| `pooling`    | 对象池、容量账本、活跃/空闲统计                                               |
| `random`     | 可复现 `SeededRandom` 和按领域派生随机流                                      |
| `save`       | 版本化存档信封、校验和、编解码和迁移入口                                      |
| `scheduling` | 固定逻辑步长、最大追赶步和 `Tickable` 调度                                    |

Kernel 不导入 `cc`、DOM、Node.js 或微信全局对象。

## 通用模块

| 模块          | 提供能力                                                 |
| ------------- | -------------------------------------------------------- |
| app-lifecycle | 应用状态、暂停栈、前后台生命周期绑定                     |
| audio         | 音量、静音、并发限制、音频句柄和释放                     |
| input         | 输入上下文栈、优先级、阻塞和快照                         |
| localization  | Locale 注册、回退链、参数格式化、语言切换观察            |
| settings      | 类型化 token、默认值、范围校验、版本迁移、回滚和变更事件 |
| rules         | compare、collection、all、any、not 和 event 条件         |
| quest         | 依赖、事件目标、进度、自动完成策略、奖励和快照           |
| guide         | 线性步骤、条件等待、输入阻塞、跳过和持久化边界           |
| reddot        | 树聚合、条件刷新、优先级和已读持久化                     |
| reward        | 处理器注册、准备、提交、回滚和幂等键                     |
| ui-flow       | 页面路由、弹窗、通知和加载状态                           |
| user-asset    | 资产定义、实例、容器、事务、查询和紧凑存档               |

模块通过构造函数显式接收依赖。功能模块之间只使用公共端口，不允许深层导入内部类。

`GuideService` 实例管理构造时传入的一条引导流程。使用 `start()` 启动，
使用 `replay()` 重新开始。多条引导由项目根据配置选择对应实例。

## 平台适配器

通用 Creator 组件与接口桥接位于 `adapters/cocos`。平台选择和 Web、微信、抖音实现位于
`adapters/platform`，业务代码继续使用相应的显式导入别名。

### Cocos

- `CocosBundleLoader`
- `CocosAssetScope`
- `CocosNodePool`
- `CocosSaveStorage`
- `CocosSettingsPersistence`
- `CocosInputSource`
- `CocosAudioBackend`
- `CocosUiPresenter`

`CocosAssetScope` 是资源作用域：`acquire(bundleName, assetPath, Type)` 返回 `AssetHandle`，
句柄同时持有 Asset 引用和 Bundle 租约。同一路径同一类型的并发加载只执行一次，
最后一个句柄 `dispose()` 时归还资源。新代码优先使用句柄，`CocosBundleLoader.loadAsset`
仍保留为低层接口。

`CocosBundleLoader.acquire(name)` 返回 Bundle 租约。每个调用方在退出时释放自己的句柄，
同一 Bundle 的最后一个框架持有者释放后才卸载。项目通过 `CocosInputBindings` 提供动作名、
键位和触摸区域，再将这些绑定传给 `CocosInputSource`。

### 微信

- 微信生命周期和前后台切换。
- 安全区和窗口信息。
- 内存告警。
- 平台服务与模块装配。

项目业务层通过 `@framework/cocos` 和 `@framework/wechat` 使用平台能力。

### 资源、UI 与音频的接入约定

- 组合根负责资源作用域的生命周期。先销毁消费资源的页面和播放器，再释放持有资源的作用域。
- `showScreen()` 按路由复用节点，`openScreen()` 返回独立实例的关闭句柄。需要多开的路由应走实例级导航。
- `CocosAudioBackend` 支持按事件键解析 Bundle 与路径，也支持使用固定 Bundle 与目录。

## 公共入口

游戏项目通过 import map 和 TypeScript `paths` 使用显式别名：

```ts
import { EventBus, ModuleRegistry, SaveService } from '@framework/kernel';
import { CocosNodePool, CocosSaveStorage } from '@framework/cocos';
import { QuestService, QuestState } from '@framework/quest';
import { SettingsService, SettingToken } from '@framework/settings';
import { UserAssetModule } from '@framework/user-asset';
```

禁止：

- 通配别名。
- 深层模块路径，例如 `@framework/modules/...`。
- `db://` 静态导入。
- 将 `import type` 绑定用于构造、调用、继承或普通值再导出。

## 生命周期

1. 项目组合根读取模块清单。
2. `ModuleRegistry` 对模块依赖执行拓扑排序。
3. 所有模块依次 `install()`，接收事件总线和调度器。
4. 模块按依赖顺序 `start()`。
5. 业务在此之后启动会话和 UI。
6. 退出时逆序 `stop()` 和 `dispose()`。

启动失败会停止已启动模块并释放已安装模块。

## 异步任务取消

通过 `@framework/kernel` 导入 `AsyncTaskManager`。项目组合根可以持有应用级实例，
通过 `ModuleContext.asyncTasks` 提供给模块，并在销毁时取消应用级任务。
场景和控制器可以各持有一个实例，在退出时取消自己管理的任务。
`start(operation)` 返回任务句柄，`task.cancel(reason)` 取消单个任务，
`manager.cancelAll(reason)` 取消调用时仍在运行或尚未开始的任务。取消后，
`task.promise` 会以 `code === 'operation-cancelled'` 的 `DomainError` 拒绝。

```ts
import { AsyncTaskManager, DomainError } from '@framework/kernel';

const tasks = new AsyncTaskManager();
const task = tasks.start(async (token) => {
    const data = await loadData();
    token.throwIfCancelled();
    applyData(data);
});

try {
    await task.promise;
} catch (error: unknown) {
    if (!(error instanceof DomainError && error.code === 'operation-cancelled')) {
        throw error;
    }
}
```

控制器退出时可调用 `tasks.cancelAll('scene-unloaded')`。支持取消的底层操作可以通过
`token.onCancel()` 接收停止通知。只能等待回调结束的操作可以像示例一样，在写入状态前
调用 `token.throwIfCancelled()`。取消回调的异常会从 `cancel()` 抛出。
`cancelAll()` 会尝试取消整批任务，再以 `AggregateError` 报告回调异常。

取消会结束调用方的等待。底层若仍可能返回待回收的句柄，通过
`start(operation, { onLateResult })` 注册回收回调。

## 事件与时间

- 事件通过 `EventBus` 传递。
- 固定逻辑步长由 `FixedStepScheduler` 驱动。
- 逻辑事件在逻辑帧末统一刷新。
- 业务不得在事件处理链中递归派发同名事件。

## 存档

升级存档内容时，在 `SaveService` 中设置目标 `contentVersion`，并通过 `migrations` 提供逐版本转换。
键为原版本，转换函数接收编码后的负载并返回下一版负载。读取时先升级负载，再交给当前编解码器；
只有显式保存时才写入新版本。

- 使用带格式版本、内容版本和校验和的存档信封。
- 每个模块拥有独立存档键和快照结构。
- 载入失败不得覆盖上一份有效存档。
- 公共存档解码入口统一处理迁移和异常。

`SaveService` 对同一个存储对象的同一个 key 按调用顺序执行读取、写入和删除。
跨存储对象的协调由宿主负责。

## 依赖

游戏项目在仓库根目录使用 npm workspace 安装依赖。不要在 `assets` 目录下创建本地 `node_modules`。

## 扩展模块

新增模块时至少完成：

1. 定义公共端口和模块生命周期。
2. 实现模块及单元测试。
3. 通过 `index.ts` 导出稳定 API。
4. 更新游戏项目 import map、TypeScript paths 和测试配置。
5. 更新项目模块清单。
6. 更新本 README 和现行设计。

## 验证

```powershell
npm run format:check
npm run lint
npm run verify
```

接入游戏项目后还需执行根目录的 `npm run verify:all` 和 Creator 构建。

## 版本

版本信息见 [public/version.ts](public/version.ts)。公共 API 的破坏性变更必须升级主版本并提供迁移说明。
