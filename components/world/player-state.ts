/**
 * Where the visitor stands (feet, metres), whatever the camera is doing. Written by <Player> every
 * frame, or from `driveState` while driving. Read inside useFrame by the map, prompts and traffic.
 */
export const playerState = { x: 0, y: 0, z: 88, yaw: 0, speed: 0 };
