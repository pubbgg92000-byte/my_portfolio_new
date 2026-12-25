/** The parts of yuka 0.7.8 the world uses. The package has no types of its own. */
declare module "yuka" {
  export class Vector3 {
    x: number; y: number; z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(v: Vector3): this;
    length(): number;
  }
  export class Quaternion { fromEuler(x: number, y: number, z: number): this }
  export class GameEntity {
    name: string; active: boolean; position: Vector3; rotation: Quaternion; boundingRadius: number;
    neighbors: GameEntity[]; neighborhoodRadius: number; updateNeighborhood: boolean; manager: EntityManager | null;
    start(): this; update(delta: number): this;
  }
  export class MovingEntity extends GameEntity { velocity: Vector3; maxSpeed: number; updateOrientation: boolean }
  export class Vehicle extends MovingEntity { mass: number; maxForce: number; steering: SteeringManager }
  export class SteeringManager { behaviors: SteeringBehavior[]; add(b: SteeringBehavior): this }
  export class SteeringBehavior { active: boolean; weight: number; calculate(vehicle: Vehicle, force: Vector3, delta: number): Vector3 }
  export class CellSpacePartitioning { constructor(width: number, height: number, depth: number, cellsX: number, cellsY: number, cellsZ: number) }
  export class EntityManager {
    entities: GameEntity[]; spatialIndex: CellSpacePartitioning | null;
    add(e: GameEntity): this; remove(e: GameEntity): this; clear(): this; update(delta: number): this;
  }
  export class Vision { constructor(owner?: GameEntity); fieldOfView: number; range: number; visible(point: Vector3): boolean }
  export class MemoryRecord { entity: GameEntity | null; timeLastSensed: number; timeBecameVisible: number; lastSensedPosition: Vector3; visible: boolean }
  export class MemorySystem {
    constructor(owner?: GameEntity); memorySpan: number; records: MemoryRecord[];
    hasRecord(e: GameEntity): boolean; createRecord(e: GameEntity): this; getRecord(e: GameEntity): MemoryRecord;
  }
  export class Goal<T extends GameEntity = GameEntity> {
    static STATUS: { ACTIVE: string; INACTIVE: string; COMPLETED: string; FAILED: string };
    owner: T; status: string;
    constructor(owner?: T);
    activate(): void; execute(): void; terminate(): void;
    completed(): boolean; failed(): boolean; activateIfInactive(): this;
  }
  export class CompositeGoal<T extends GameEntity = GameEntity> extends Goal<T> {
    subgoals: Goal<T>[];
    addSubgoal(g: Goal<T>): this; clearSubgoals(): this; currentSubgoal(): Goal<T> | null; executeSubgoals(): string; hasSubgoals(): boolean;
  }
  export class GoalEvaluator<T extends GameEntity = GameEntity> { characterBias: number; constructor(bias?: number); calculateDesirability(owner: T): number; setGoal(owner: T): void }
  export class Think<T extends GameEntity = GameEntity> extends CompositeGoal<T> { evaluators: GoalEvaluator<T>[]; addEvaluator(e: GoalEvaluator<T>): this; arbitrate(): this }
}
