import { Node } from 'cc';

export class Shake {
    private _initial_x: number = 0;
    private _initial_y: number = 0;
    private _strength_x: number = 0;
    private _strength_y: number = 0;

    /**
     * 创建抖动动画
     * @param duration   动画持续时长
     * @param strength_x 抖动幅度：x方向
     * @param strength_y 抖动幅度：y方向
     */
    public static create(duration: number, strength_x: number, strength_y: number): Shake {
        let act: Shake = new Shake();
        act.initWithDuration(duration, strength_x, strength_y);
        return act;
    }

    public initWithDuration(duration: number, strength_x: number, strength_y: number): boolean {
        this._strength_x = strength_x;
        this._strength_y = strength_y;
        return true;
    }

    public fgRangeRand(min: number, max: number): number {
        let rnd: number = Math.random();
        return rnd * (max - min) + min;
    }

    public update(time: number): void {
        let randx = this.fgRangeRand(-this._strength_x, this._strength_x);
        let randy = this.fgRangeRand(-this._strength_y, this._strength_y);
        this._target?.setPosition(randx + this._initial_x, randy + this._initial_y, 0);
    }

    private _target: Node | null = null;

    public startWithTarget(target: Node): void {
        this._target = target;
        this._initial_x = target.position.x;
        this._initial_y = target.position.y;
    }

    public stop(): void {
        this._target?.setPosition(this._initial_x, this._initial_y, 0);
        this._target = null;
    }
}
