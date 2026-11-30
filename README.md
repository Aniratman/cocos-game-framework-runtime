# Cocos Game Framework Runtime

Cocos Creator 3.8.x 项目的可复用 TypeScript 运行时内核与通用模块集合。核心层不依赖 Creator 节点，可作为 Git submodule 接入不同游戏项目。

## 设计目标

- 严格 TypeScript，禁止 `any`。
- Kernel 不导入 `cc`、DOM 或微信全局对象。
- 模块通过构造函数和稳定公共端口注入依赖。
- 生命周期、取消、结果类型和事件通信使用统一契约。
- 高频对象通过对象池复用。
- 业务系统不直接依赖 Creator 节点、场景或 UI 组件。

## 目录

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
├─ public/
├─ package.json
└─ tsconfig.json
```

## 公共入口

项目通过 import map 和 TypeScript `paths` 使用显式别名：

```ts
import { EventBus, OperationResult } from '@framework/kernel';
import { GuideService } from '@framework/guide';
import { RewardService } from '@framework/reward';
import { LocalizationService } from '@framework/localization';
```

禁止从模块内部文件深层导入。新增公共模块时，必须同时更新项目 `import-map.json`、根 `tsconfig.json` 和测试配置。

## 已提供的核心能力

- 强类型事件总线。
- 固定步长时钟。
- 可复现随机数。
- 对象池及统计接口。
- 存档信封、校验和编解码接口。
- 模块生命周期与拓扑依赖排序。
- 用户资产、奖励、规则、任务、引导、本地化、红点、设置、输入、音频和页面流模块。

## 接入方式

在游戏项目中通过 Git submodule 放在 Creator 可加载的脚本目录，并由项目组合根完成适配器注入和模块注册。根项目使用 npm workspace 安装依赖，不要在 `assets` 下安装 `node_modules`。

## 验证

```powershell
npm run format:check
npm run lint
npm run verify:types
npm test
npm run verify
```

## 当前边界

当前子模块提供平台无关内核和通用模块。Cocos、微信等平台适配器暂时位于父项目边界，尚未迁入本子模块。已知缺口和迁移建议记录在父项目的 `docs/qa/DesignConformanceIssues.md`。

版本信息参见 [public/version.ts](public/version.ts)。
