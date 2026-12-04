import type { InputService, InputVector } from '@framework/input';
import type { Disposable } from '@framework/kernel';
import { EventKeyboard, EventTouch, Input, KeyCode, input, view } from 'cc';

interface TouchOrigin {
    readonly id: number;
    readonly x: number;
    readonly y: number;
}

export interface CocosInputBindings {
    readonly movement?: {
        readonly action: string;
        readonly keys?: {
            readonly left: KeyCode;
            readonly right: KeyCode;
            readonly up: KeyCode;
            readonly down: KeyCode;
        };
    };
    readonly buttons?: ReadonlyMap<KeyCode, string>;
    readonly touch?: (position: InputVector) => 'movement' | { readonly action: string } | null;
}

export class CocosInputSource {
    private readonly pressed = new Set<KeyCode>();
    private readonly actionTouches = new Map<number, string>();
    private subscription: Disposable | null = null;
    private touch: TouchOrigin | null = null;
    private touchVector: InputVector = { x: 0, y: 0 };

    public constructor(
        private readonly service: InputService,
        private readonly bindings: CocosInputBindings,
    ) {}

    public start(): Disposable {
        if (this.subscription !== null) {
            return this.subscription;
        }

        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        const subscription: Disposable = {
            dispose: () => {
                if (this.subscription !== subscription) {
                    return;
                }
                this.subscription = null;
                input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
                input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
                input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
                input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
                input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
                input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
                this.clear();
            },
        };
        this.subscription = subscription;
        return subscription;
    }

    private readonly onKeyDown = (event: EventKeyboard): void => {
        this.pressed.add(event.keyCode);
        this.refreshKey(event.keyCode);
    };

    private readonly onKeyUp = (event: EventKeyboard): void => {
        this.pressed.delete(event.keyCode);
        this.refreshKey(event.keyCode);
    };

    private refreshKey(key: KeyCode): void {
        this.refreshMove();
        const action = this.bindings.buttons?.get(key);
        if (action !== undefined) {
            this.refreshAction(action);
        }
    }

    private readonly onTouchStart = (event: EventTouch): void => {
        const id = event.getID();
        if (
            id === null ||
            this.bindings.touch === undefined ||
            this.touch?.id === id ||
            this.actionTouches.has(id)
        ) {
            return;
        }
        const location = event.getUILocation();
        const size = view.getVisibleSize();
        if (size.width <= 0 || size.height <= 0) {
            return;
        }
        const binding = this.bindings.touch({
            x: location.x / size.width,
            y: location.y / size.height,
        });
        if (binding === 'movement' && this.touch === null && this.bindings.movement !== undefined) {
            this.touch = { id, x: location.x, y: location.y };
        } else if (binding !== null && binding !== 'movement') {
            this.actionTouches.set(id, binding.action);
            this.refreshAction(binding.action);
        }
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
        const id = event.getID();
        if (id === null) {
            return;
        }
        if (this.touch?.id === id) {
            this.touch = null;
            this.touchVector = { x: 0, y: 0 };
            this.refreshMove();
            return;
        }

        const action = this.actionTouches.get(id);
        if (action !== undefined) {
            this.actionTouches.delete(id);
            this.refreshAction(action);
        }
    };

    private refreshMove(): void {
        const movement = this.bindings.movement;
        if (movement === undefined) {
            return;
        }
        const keys = movement.keys;
        const keyboardX =
            keys === undefined
                ? 0
                : Number(this.pressed.has(keys.right)) - Number(this.pressed.has(keys.left));
        const keyboardY =
            keys === undefined
                ? 0
                : Number(this.pressed.has(keys.up)) - Number(this.pressed.has(keys.down));
        const combined = normalize(keyboardX + this.touchVector.x, keyboardY + this.touchVector.y);
        this.service.setActionValue(movement.action + '.x', combined.x);
        this.service.setActionValue(movement.action + '.y', combined.y);
    }

    private refreshAction(action: string): void {
        const keyboardPressed = Array.from(this.pressed).some(
            (key) => this.bindings.buttons?.get(key) === action,
        );
        const touchPressed = Array.from(this.actionTouches.values()).includes(action);
        this.service.setActionValue(action, keyboardPressed || touchPressed);
    }

    private clear(): void {
        const actions = new Set(this.actionTouches.values());
        for (const key of this.pressed) {
            const action = this.bindings.buttons?.get(key);
            if (action !== undefined) {
                actions.add(action);
            }
        }
        this.pressed.clear();
        this.touch = null;
        this.actionTouches.clear();
        this.touchVector = { x: 0, y: 0 };
        this.refreshMove();
        for (const action of actions) {
            this.service.setActionValue(action, false);
        }
    }
}

function normalize(x: number, y: number): InputVector {
    const length = Math.hypot(x, y);
    if (length <= 0.001) {
        return { x: 0, y: 0 };
    }

    const scale = Math.min(1, length) / length;
    return { x: x * scale, y: y * scale };
}
