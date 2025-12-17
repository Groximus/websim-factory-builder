import * as THREE from 'three';

export class UI {
  constructor(game) {
    this.game = game;
    window.game = game;

    this.inventory = {
      conveyor: 0,
      spawner: 0,
      smelter: 0
    };

    this.inventoryOpen = false;

    this.moneyEl = document.getElementById('money');
    this.levelEl = document.getElementById('level');
    this.xpEl = document.getElementById('xp');
    this.xpNeededEl = document.getElementById('xpNeeded');
    this.inventoryEl = document.getElementById('inventory');
    this.inventoryGridEl = document.getElementById('inventoryGrid');
    this.tooltipEl = document.getElementById('tooltip');
    this.tooltipContentEl = document.getElementById('tooltipContent');

    this.raycaster = new THREE.Raycaster();

    this.setupEventListeners();
    this.updateInventory();
  }

  setupEventListeners() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'q' || e.key === 'Tab' || e.key === 'i') {
        e.preventDefault();
        this.toggleInventory();
      }
    });
  }

  toggleInventory() {
    this.inventoryOpen = !this.inventoryOpen;
    this.inventoryEl.classList.toggle('active', this.inventoryOpen);

    if (this.inventoryOpen) {
      document.exitPointerLock();
    }
  }

  updateMoney() {
    this.moneyEl.textContent = Math.floor(this.game.money);
  }

  updateLevel(level, xp, xpNeeded) {
    this.levelEl.textContent = level;
    this.xpEl.textContent = Math.floor(xp);
    this.xpNeededEl.textContent = xpNeeded;
  }

  addItem(type, count = 1) {
    this.inventory[type] = (this.inventory[type] || 0) + count;
    this.updateInventory();
  }

  useItem(type) {
    if (this.inventory[type] > 0) {
      this.inventory[type]--;
      this.updateInventory();
      return true;
    }
    return false;
  }

  updateInventory() {
    this.inventoryGridEl.innerHTML = '';

    for (const [type, count] of Object.entries(this.inventory)) {
      if (count > 0) {
        const item = document.createElement('div');
        item.className = 'inventory-item';
        item.innerHTML = `
          <div class="item-name">${type}</div>
          <div class="item-count">x${count}</div>
        `;
        item.addEventListener('click', () => {
          this.inventoryOpen = false;
          this.inventoryEl.classList.remove('active');
          this.game.buildMode.enter(type);
        });
        this.inventoryGridEl.appendChild(item);
      }
    }
  }

  updateTooltip() {
    if (this.game.buildMode.active || this.inventoryOpen) {
      this.tooltipEl.classList.remove('active');
      return;
    }

    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.game.camera);
    const intersects = this.raycaster.intersectObjects(this.game.scene.children, true);

    let closestBall = null;
    let closestDistance = 5;

    for (const intersect of intersects) {
      if (intersect.object.userData.ball) {
        if (intersect.distance < closestDistance) {
          closestBall = intersect.object.userData.ball;
          closestDistance = intersect.distance;
        }
      }
    }

    if (closestBall) {
      this.tooltipEl.classList.add('active');
      this.tooltipContentEl.innerHTML = `
        <div class="tooltip-stat">Value: $${closestBall.value}</div>
        <div class="tooltip-stat">Size: ${closestBall.size.toFixed(2)}</div>
        <div class="tooltip-stat">Health: ${closestBall.health}</div>
        <div class="tooltip-stat">Material: ${closestBall.material}</div>
      `;
    } else {
      this.tooltipEl.classList.remove('active');
    }
  }
}