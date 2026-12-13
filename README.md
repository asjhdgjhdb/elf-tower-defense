# 精灵守塔 Elf Tower Defense

精灵主角站高塔防御的单直线卡牌塔防游戏：手机横屏、主角自动平 A、玩家拖卡释放技能、元素攒放与顶部 CD 循环、200 关每关 30 波。

## 仓库内容

- `client/` 前端源码（React + TypeScript + Canvas）
- `server/` 后端源码（账号、云存档、排行榜）
- `drizzle/` 数据库表结构
- `docs/` 设计文档、特效提示词、GitHub 借鉴清单

注：美术素材（图片）未包含在本仓库中，完整包另行分享。`package.json` 中的 `@hatch/space-sdk` 为 Muse 平台内部依赖，在平台外运行需替换该依赖并适配 `server/src/actions.ts` 的平台接口。
