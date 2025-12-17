export class LevelSystem {
  constructor(game) {
    this.game = game;
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 10;
    
    this.levelupEl = document.getElementById('levelup');
    this.levelupOptionsEl = document.getElementById('levelupOptions');
  }
  
  addXP(amount) {
    this.xp += amount;
    
    if (this.xp >= this.xpNeeded) {
      this.levelUp();
    }
    
    this.game.ui.updateLevel(this.level, this.xp, this.xpNeeded);
  }
  
  levelUp() {
    this.level++;
    this.xp -= this.xpNeeded;
    this.xpNeeded = Math.floor(this.xpNeeded * 1.5);
    
    this.showLevelUpOptions();
  }
  
  showLevelUpOptions() {
    document.exitPointerLock();
    this.levelupEl.classList.add('active');
    this.levelupOptionsEl.innerHTML = '';
    
    const options = this.generateOptions();
    
    for (const option of options) {
      const optionEl = document.createElement('div');
      optionEl.className = 'levelup-option';
      optionEl.innerHTML = `
        <div class="option-name">${option.name}</div>
        <div class="option-charges">+${option.charges}</div>
      `;
      optionEl.addEventListener('click', () => {
        this.selectOption(option);
      });
      this.levelupOptionsEl.appendChild(optionEl);
    }
  }
  
  generateOptions() {
    const types = ['conveyor', 'spawner', 'smelter'];
    const options = [];
    
    for (let i = 0; i < 6; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const charges = Math.floor(Math.random() * 3) + 1;
      
      options.push({
        name: type.charAt(0).toUpperCase() + type.slice(1),
        type: type,
        charges: charges
      });
    }
    
    return options;
  }
  
  selectOption(option) {
    this.game.ui.addItem(option.type, option.charges);
    this.levelupEl.classList.remove('active');
    this.game.ui.updateLevel(this.level, this.xp, this.xpNeeded);
  }
}

