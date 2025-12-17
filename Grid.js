export class Grid {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.cellSize = 1;
    this.grid = Array(height).fill().map(() => Array(width).fill(null));
  }
  
  gridToWorld(gridX, gridZ) {
    return {
      x: (gridX - this.width / 2) * this.cellSize + this.cellSize / 2,
      z: (gridZ - this.height / 2) * this.cellSize + this.cellSize / 2
    };
  }
  
  worldToGrid(worldX, worldZ) {
    return {
      x: Math.floor(worldX / this.cellSize + this.width / 2),
      z: Math.floor(worldZ / this.cellSize + this.height / 2)
    };
  }
  
  canPlace(gridX, gridZ) {
    if (gridX < 0 || gridX >= this.width || gridZ < 0 || gridZ >= this.height) {
      return false;
    }
    return this.grid[gridZ][gridX] === null;
  }
  
  placeObject(gridX, gridZ, type) {
    if (this.canPlace(gridX, gridZ)) {
      this.grid[gridZ][gridX] = type;
      return true;
    }
    return false;
  }
}

