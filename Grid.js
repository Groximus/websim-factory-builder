import * as THREE from 'three';

export class Grid {
  constructor(game) {
    this.game = game;
    this.cellSize = 2;
    this.gridSize = 20;
    this.grid = new Map();
    
    this.createGridHelper();
  }
  
  createGridHelper() {
    const size = this.gridSize * this.cellSize;
    const divisions = this.gridSize;
    const gridHelper = new THREE.GridHelper(size, divisions, 0x666666, 0x444444);
    gridHelper.position.y = 0.01;
    this.game.scene.add(gridHelper);
  }
  
  worldToGrid(worldPos) {
    return {
      x: Math.floor((worldPos.x + this.gridSize * this.cellSize / 2) / this.cellSize),
      y: Math.floor(worldPos.y / this.cellSize),
      z: Math.floor((worldPos.z + this.gridSize * this.cellSize / 2) / this.cellSize)
    };
  }
  
  gridToWorld(gridPos) {
    return new THREE.Vector3(
      gridPos.x * this.cellSize - this.gridSize * this.cellSize / 2 + this.cellSize / 2,
      gridPos.y * this.cellSize + this.cellSize / 2,
      gridPos.z * this.cellSize - this.gridSize * this.cellSize / 2 + this.cellSize / 2
    );
  }
  
  getKey(gridPos) {
    return `${gridPos.x},${gridPos.y},${gridPos.z}`;
  }
  
  isOccupied(gridPos) {
    return this.grid.has(this.getKey(gridPos));
  }
  
  canPlace(gridPos) {
    if (this.isOccupied(gridPos)) return false;
    
    // Must be on ground or on top of something
    if (gridPos.y === 0) return true;
    
    const below = { x: gridPos.x, y: gridPos.y - 1, z: gridPos.z };
    return this.isOccupied(below);
  }
  
  placeObject(gridPos, object) {
    this.grid.set(this.getKey(gridPos), object);
  }
  
  removeObject(gridPos) {
    this.grid.delete(this.getKey(gridPos));
  }
  
  getObject(gridPos) {
    return this.grid.get(this.getKey(gridPos));
  }
}

