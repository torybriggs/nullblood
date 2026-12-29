import * as Phaser from 'phaser'
new Phaser.Game({ type: Phaser.WEBGL, scene: { create() { this.add.rectangle(10, 10, 10, 10, 0xffffff); window.ok = true } } })
