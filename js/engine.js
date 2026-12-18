// teisan · engine（入口：只做 import + 启动。P4 步 1 起实现拆到 app/state.js、app/main.js、view/world.js）
import { boot } from './app/main.js';

// P4-4d（B-08）：原来这里连调两次 boot()（拆分时为「零语义变更」照搬旧 engine.js 的两处调用）→ 标题 / 面板的监听挂两份。
// 现在只调一次；boot 自身也有闸（art.booted），重复调用直接返回。
boot();
