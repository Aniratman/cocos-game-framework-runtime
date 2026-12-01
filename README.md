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
│  └─ wechat/
├─ public/
├─ package.json
└─ tsconfig.json
```

## Kernel

| 子系统       | 职责                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------- |
| `config`     | 只读配置表、主键索引和配置仓库                                                               |
| `contracts`  | `GameModule`、`ModuleContext`、`OperationResult`、`DomainError`、`CancelToken`、`Disposable` |
| `events`     | 强类型事件订阅、优先级、递归保护和帧末刷新                                                   |
| `modules`    | 模块注册、拓扑排序、启动、停止和失败回滚                                                     |
| `pooling`    | 对象池、容量账本、活跃/空闲统计                                                              |
| `random`     | 可复现 `SeededRandom` 和按领域派生随机流                                                     |
| `save`       | 版本化存档信封、校验和、编解码和迁移入口                                                     |
| `scheduling` | 固定逻辑步长、最大追赶步和 `Tickable` 调度                                                   |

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

## 平台适配器

### Cocos

- `CocosBundleLoader`
- `CocosNodePool`
- `CocosSaveStorage`
- `CocosSettingsPersistence`
- `CocosInputSource`
- `CocosAudioBackend`
- `CocosUiPresenter`

### 微信

- 微信生命周期和前后台切换。
- 安全区和窗口信息。
- 内存告警。
- 平台服务与模块装配。

项目业务层通过 `@framework/cocos` 和 `@framework/wechat` 使用平台能力。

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

## 事件与时间

- 事件通过 `EventBus` 传递。
- 固定逻辑步长由 `FixedStepScheduler` 驱动。
- 逻辑事件在逻辑帧末统一刷新。
- 业务不得在事件处理链中递归派发同名事件。

## 存档

- 使用带格式版本、内容版本和校验和的存档信封。
- 每个模块拥有独立存档键和快照结构。
- 载入失败不得覆盖上一份有效存档。
- 公共存档解码入口统一处理迁移和异常。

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
