import * as THREE from 'three';

export class BuildMode {
  constructor(scene, camera, grid) {
    this.scene = scene;
    this.camera = camera;
    this.grid = grid;
    
    this.active = false;
    this.currentType = null;
    this.rotation = 0;
    this.previewMesh = null;
    
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    
    this.setupEventListeners();
  }
  
  setupEventListeners() {
    document.addEventListener('mousemove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });
    
    document.addEventListener('click', (e) => {
      if (this.active && e.button === 0) {
        this.place();
      }
    });
    
    document.addEventListener('keydown', (e) => {
      if (this.active && e.key === 'r') {
        this.rotation += Math.PI / 2;
        this.updatePreview();
      }
      if (this.active && e.key === 'Escape') {
        this.exit();
      }
    });
  }
  
  enter(type) {
    this.active = true;
    this.currentType = type;
    this.rotation = 0;
    this.createPreview();
  }
  
  exit() {
    this.active = false;
    this.currentType = null;
    if (this.previewMesh) {
      this.scene.remove(this.previewMesh);
      this.previewMesh = null;
    }
  }
  
  createPreview() {
    let geometry, material;
    
    if (this.currentType === 'conveyor') {
      geometry = new THREE.BoxGeometry(1, 0.1, 1);
      material = new THREE.MeshStandardMaterial({ 
        color: 0x404040,
        transparent: true,
        opacity: 0.6
      });
    } else if (this.currentType === 'spawner') {
      geometry = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 16);
      material = new THREE.MeshStandardMaterial({ 
        color: 0x4169E1,
        transparent: true,
        opacity: 0.6
      });
    } else if (this.currentType === 'smelter') {
      geometry = new THREE.BoxGeometry(0.9, 0.6, 0.9);
      material = new THREE.MeshStandardMaterial({ 
        color: 0xFF4500,
        transparent: true,
        opacity: 0.6
      });
    }
    
    this.previewMesh = new THREE.Mesh(geometry, material);
    this.scene.add(this.previewMesh);
  }
  
  update() {
    if (!this.active || !this.previewMesh) return;
    
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersection = new THREE.Vector3();
    this.raycaster.ray.intersectPlane(plane, intersection);
    
    const gridPos = this.grid.worldToGrid(intersection.x, intersection.z);
    const worldPos = this.grid.gridToWorld(gridPos.x, gridPos.z);
    
    this.previewMesh.position.set(worldPos.x, 0.25, worldPos.z);
    this.previewMesh.rotation.y = this.rotation;
    
    const canPlace = this.grid.canPlace(gridPos.x, gridPos.z);
    this.previewMesh.material.color.setHex(canPlace ? 0x00ff00 : 0xff0000);
  }
  
  updatePreview() {
    if (this.previewMesh) {
      this.previewMesh.rotation.y = this.rotation;
    }
  }
  
  place() {
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersection = new THREE.Vector3();
    this.raycaster.ray.intersectPlane(plane, intersection);
    
    const gridPos = this.grid.worldToGrid(intersection.x, intersection.z);
    
    // Don't allow spawners on edge
    if (this.currentType === 'spawner') {
      if (gridPos.x === 0 || gridPos.x === this.grid.width - 1 ||
          gridPos.z === 0 || gridPos.z === this.grid.height - 1) {
        return;
      }
    }
    
    if (window.game && window.game.placeConveyor(gridPos.x, gridPos.z, this.currentType, this.rotation)) {
      window.game.ui.useItem(this.currentType);
      if (window.game.ui.inventory[this.currentType] === 0) {
        this.exit();
      }
    }
  }
}