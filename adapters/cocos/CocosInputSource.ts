import { InputService } from '@framework/input';
import type { InputVector } from '@framework/input';
import type { Disposable } from '@framework/kernel';
import { EventKeyboard, EventTouch, Input, KeyCode, input, view } from 'cc';

interface TouchOrigin {
    readonly id: number;
    readonly x: number;
    readonly y: number;
}

const MOVE_ACTIONS = ['move.x', 'move.y'] as const;
const ATTACK_KEYS = new Set([KeyCode.SPACE, KeyCode.KEY_J]);
const SKILL_KEYS = new Map<KeyCode, string>([
    [KeyCode.KEY_K, 'skill.primary'],
    [KeyCode.DIGIT_1, 'skill.secondary'],
    [KeyCode.DIGIT_2, 'skill.utility'],
]);

/**
 * 将键盘和触摸输入转换为平台无关的 InputService 动作。
 *
 * 调用示例：`const disposable = new CocosInputSource(inputService).start();`
 * 注意事项：该类不直接驱动角色，只写入 `move`、`attack`、`skill.*` 动作。
 */
export class CocosInputSource {
    private readonly pressed = new Set<KeyCode>();
    private touch: TouchOrigin | null = null;
    private actionTouchId: number | null = null;
    private actionTouchName: 'attack' | 'skill.primary' | null = null;
    private touchVector: InputVector = {
        x: 0,
        y: 0,
    };

    public constructor(private readonly service: InputService) {}

    public start(): Disposable {
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        return {
            dispose: () => {
                input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
                input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
                input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
                input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
                input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
                input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
                this.clear();
            },
        };
    }

    private readonly onKeyDown = (event: EventKeyboard): void => {
        this.pressed.add(event.keyCode);
        this.refreshMove();

        if (ATTACK_KEYS.has(event.keyCode)) {
            this.service.setActionValue('attack', true);
        }

        const skill = SKILL_KEYS.get(event.keyCode);
        if (skill !== undefined) {
            this.service.setActionValue(skill, true);
        }
    };

    private readonly onKeyUp = (event: EventKeyboard): void => {
        this.pressed.delete(event.keyCode);
        this.refreshMove();

        if (ATTACK_KEYS.has(event.keyCode)) {
            this.service.setActionValue('attack', false);
        }

        const skill = SKILL_KEYS.get(event.keyCode);
        if (skill !== undefined) {
            this.service.setActionValue(skill, false);
        }
    };

    private readonly onTouchStart = (event: EventTouch): void => {
        const location = event.getUILocation();
        const size = view.getVisibleSize();
        const touchId = event.getID();
        if (touchId === null) {
            return;
        }
        if (location.x < size.width * 0.5) {
            this.touch = {
                id: touchId,
                x: location.x,
                y: location.y,
            };
            this.touchVector = {
                x: 0,
                y: 0,
            };
            this.refreshMove();
            return;
        }

        const action = location.y > size.height * 0.72 ? 'skill.primary' : 'attack';
        this.actionTouchId = touchId;
        this.actionTouchName = action;
        this.service.setActionValue(action, true);
    };

    private readonly onTouchMove = (event: EventTouch): void => {
        if (this.touch === null || this.touch.id !== event.getID()) {
            return;
        }

        const location = event.getUILocation();
        this.touchVector = normalize(location.x - this.touch.x, location.y - this.touch.y);
        this.refreshMove();
    };

    private readonly onTouchEnd = (event: EventTouch): void => {
        if (this.touch !== null && this.touch.id === event.getID()) {
            this.touch = null;
            this.touchVector = {
                x: 0,
                y: 0,
            };
            this.refreshMove();
            return;
        }

        if (this.actionTouchId === event.getID() && this.actionTouchName !== null) {
            this.service.setActionValue(this.actionTouchName, false);
            this.actionTouchId = null;
            this.actionTouchName = null;
        }
    };

    private refreshMove(): void {
        const keyboardX =
            Number(this.pressed.has(KeyCode.KEY_D)) - Number(this.pressed.has(KeyCode.KEY_A));
        const keyboardY =
            Number(this.pressed.has(KeyCode.KEY_W)) - Number(this.pressed.has(KeyCode.KEY_S));
        const combined = normalize(keyboardX + this.touchVector.x, keyboardY + this.touchVector.y);
        this.service.setActionValue(MOVE_ACTIONS[0], combined.x);
        this.service.setActionValue(MOVE_ACTIONS[1], combined.y);
    }

    private clear(): void {
        this.pressed.clear();
        this.touch = null;
        this.actionTouchId = null;
        this.actionTouchName = null;
        this.touchVector = {
            x: 0,
            y: 0,
        };
        this.service.setActionValue('move.x', 0);
        this.service.setActionValue('move.y', 0);
        this.service.setActionValue('attack', false);
        this.service.setActionValue('skill.primary', false);
    }
}

function normalize(x: number, y: number): InputVector {
    const length = Math.hypot(x, y);
    if (length <= 0.001) {
        return {
            x: 0,
            y: 0,
        };
    }

    const scale = Math.min(1, length) / length;
    return {
        x: x * scale,
        y: y * scale,
    };
}
