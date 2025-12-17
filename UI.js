import * as THREE from 'three';
import { ConveyorBelt } from './ConveyorBelt.js';
import { Smelter } from './Smelter.js';
import { Spawner } from './Spawner.js';

export class UI {
  constructor(game) {
    this.game = game;
    
    this.moneyEl = document.getElementById('money-value');
    this.levelEl = document.getElementById('level-value');
    this.xpFillEl = document.getElementById('xp-fill');
    this.inventoryEl = document.getElementById('inventory');
    this.inventoryGridEl = document.getElementById('inventory-grid');
    this.levelUpEl = document.getElementById('level-up');
    this.tooltipEl = document.getElementById('tooltip');
    
    this.isInventoryOpen = false;
    this.isLevelUpOpen = false;
    
    this.inventory = {
      conveyorBelt: 3,
      smelter: 1,
      spawner: 0
    };
    
    this.buildMode = false;
    this.buildItem = null;
    this.buildPreview = null;
    this.buildRotation = 0;
    
    this.setupEventListeners();
    this.updateInventory();
  }
  
  setupEventListeners() {
    document.getElementById('close-inventory').addEventListener('click', () => {
      this.toggleInventory();
    });
    
    this.game.renderer.domElement.addEventListener('click', () => {
      if (this.buildMode) {
        this.placeBuildItem();
      }
    });
  }
  
  updateMoney(amount) {
    this.moneyEl.textContent = Math.floor(amount);
  }
  
  updateLevel(level) {
    this.levelEl.textContent = level;
  }
  
  updateXP(xp, maxXp) {
    const percent = (xp / maxXp) * 100;
    this.xpFillEl.style.width = `${percent}%`;
  }
  
  toggleInventory() {
    this.isInventoryOpen = !this.isInventoryOpen;
    this.inventoryEl.classList.toggle('hidden', !this.isInventoryOpen);
    
    if (this.isInventoryOpen) {
      this.updateInventory();
    } else {
      this.exitBuildMode();
    }
  }
  
  updateInventory() {
    this.inventoryGridEl.innerHTML = '';
    
    const items = [
      { type: 'conveyorBelt', icon: '➡️', name: 'Conveyor Belt', count: this.inventory.conveyorBelt },
      { type: 'smelter', icon: '🔥', name: 'Smelter', count: this.inventory.smelter },
      { type: 'spawner', icon: '⚙️', name: 'Spawner', count: this.inventory.spawner }
    ];
    
    for (const item of items) {
      const el = document.createElement('div');
      el.className = 'inventory-item';
      if (item.count === 0) el.style.opacity = '0.5';
      
      el.innerHTML = `
        <div class="item-icon">${item.icon}</div>
        <div>${item.name}</div>
        <div class="item-count">x${item.count}</div>
      `;
      
      if (item.count > 0) {
        el.addEventListener('click', () => this.selectItem(item.type, el));
      }
      
      this.inventoryGridEl.appendChild(el);
    }
  }
  
  selectItem(type, el) {
    // Deselect all
    document.querySelectorAll('.inventory-item').forEach(item => {
      item.classList.remove('selected');
    });
    
    el.classList.add('selected');
    this.enterBuildMode(type);
  }
  
  enterBuildMode(type) {
    this.buildMode = true;
    this.buildItem = type;
    this.buildRotation = 0;
    this.toggleInventory();
    
    this.createBuildPreview();
  }
  
  exitBuildMode() {
    this.buildMode = false;
    this.buildItem = null;
    
    if (this.buildPreview) {
      this.game.scene.remove(this.buildPreview);
      this.buildPreview = null;
    }
  }
  
  createBuildPreview() {
    if (this.buildPreview) {
      this.game.scene.remove(this.buildPreview);
    }
    
    let geometry, material;
    
    if (this.buildItem === 'conveyorBelt') {
      geometry = new THREE.BoxGeometry(1.8, 0.2, 1.8);
      material = new THREE.MeshStandardMaterial({
        color: 0x34495e,
        transparent: true,
        opacity: 0.6
      });
    } else if (this.buildItem === 'smelter') {
      geometry = new THREE.CylinderGeometry(0.8, 0.9, 0.5, 8);
      material = new THREE.MeshStandardMaterial({
        color: 0xe74c3c,
        transparent: true,
        opacity: 0.6
      });
    } else if (this.buildItem === 'spawner') {
      geometry = new THREE.BoxGeometry(1.8, 0.3, 1.8);
      material = new THREE.MeshStandardMaterial({
        color: 0x3498db,
        transparent: true,
        opacity: 0.6
      });
    }
    
    this.buildPreview = new THREE.Mesh(geometry, material);
    this.game.scene.add(this.buildPreview);
  }
  
  rotateBuildPreview() {
    this.buildRotation += Math.PI / 2;
    if (this.buildRotation >= Math.PI * 2) this.buildRotation = 0;
  }
  
  placeBuildItem() {
    const raycaster = this.game.player.getRaycast();
    const intersects = raycaster.intersectObjects(this.game.scene.children, true);
    
    if (intersects.length > 0) {
      const point = intersects[0].point;
      const gridPos = this.game.grid.worldToGrid(point);
      
      if (this.game.grid.canPlace(gridPos) && this.inventory[this.buildItem] > 0) {
        let obj;
        
        if (this.buildItem === 'conveyorBelt') {
          obj = new ConveyorBelt(this.game, gridPos, this.buildRotation);
          this.game.conveyorBelts.push(obj);
        } else if (this.buildItem === 'smelter') {
          obj = new Smelter(this.game, gridPos);
          this.game.smelters.push(obj);
        } else if (this.buildItem === 'spawner') {
          const dir = new THREE.Vector3(0, 0, 1);
          dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.buildRotation);
          obj = new Spawner(this.game, gridPos, dir);
          this.game.spawners.push(obj);
        }
        
        this.game.grid.placeObject(gridPos, obj);
        this.inventory[this.buildItem]--;
        
        if (this.inventory[this.buildItem] === 0) {
          this.exitBuildMode();
        }
      }
    }
  }
  
  update() {
    if (this.buildMode && this.buildPreview) {
      const raycaster = this.game.player.getRaycast();
      const intersects = raycaster.intersectObjects(this.game.scene.children, true);
      
      if (intersects.length > 0) {
        const point = intersects[0].point;
        const gridPos = this.game.grid.worldToGrid(point);
        const worldPos = this.game.grid.gridToWorld(gridPos);
        
        this.buildPreview.position.copy(worldPos);
        this.buildPreview.rotation.y = this.buildRotation;
        
        const canPlace = this.game.grid.canPlace(gridPos);
        this.buildPreview.material.color.setHex(canPlace ? 0x00ff00 : 0xff0000);
      }
    }
    
    // Tooltip
    this.updateTooltip();
  }
  
  updateTooltip() {
    const raycaster = this.game.player.getRaycast();
    const intersects = raycaster.intersectObjects(this.game.scene.children, true);
    
    let found = false;
    for (const intersect of intersects) {
      if (intersect.object.userData.ball) {
        const ball = intersect.object.userData.ball;
        const distance = this.game.camera.position.distanceTo(ball.mesh.position);
        
        if (distance < 5) {
          this.tooltipEl.textContent = ball.getStats();
          this.tooltipEl.classList.remove('hidden');
          this.tooltipEl.style.left = '50%';
          this.tooltipEl.style.top = '50%';
          this.tooltipEl.style.transform = 'translate(-50%, -50%)';
          found = true;
          break;
        }
      }
    }
    
    if (!found) {
      this.tooltipEl.classList.add('hidden');
    }
  }
  
  showLevelUpScreen() {
    this.isLevelUpOpen = true;
    this.levelUpEl.classList.remove('hidden');
    
    const rewardOptions = document.getElementById('reward-options');
    rewardOptions.innerHTML = '';
    
    const possibleRewards = [
      { type: 'conveyorBelt', icon: '➡️', name: 'Conveyor Belt', count: Math.floor(Math.random() * 3) + 2 },
      { type: 'smelter', icon: '🔥', name: 'Smelter', count: 1 },
      { type: 'spawner', icon: '⚙️', name: 'Spawner', count: 1 },
      { type: 'conveyorBelt', icon: '➡️', name: 'Conveyor Belt', count: Math.floor(Math.random() * 2) + 1 },
      { type: 'smelter', icon: '🔥', name: 'Smelter', count: Math.floor(Math.random() * 2) + 1 },
      { type: 'conveyorBelt', icon: '➡️', name: 'Conveyor Belt', count: Math.floor(Math.random() * 4) + 1 }
    ];
    
    // Shuffle and pick 6
    const shuffled = possibleRewards.sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, 6);
    
    for (const reward of selected) {
      const el = document.createElement('div');
      el.className = 'reward-option';
      
      el.innerHTML = `
        <div class="reward-icon">${reward.icon}</div>
        <div class="reward-name">${reward.name}</div>
        <div class="reward-count">+${reward.count}</div>
      `;
      
      el.addEventListener('click', () => this.selectReward(reward));
      
      rewardOptions.appendChild(el);
    }
  }
  
  selectReward(reward) {
    this.inventory[reward.type] += reward.count;
    this.isLevelUpOpen = false;
    this.levelUpEl.classList.add('hidden');
  }
}

