// Minimalbeispiel aus der Anleitung: fährt direkt auf den Gegner zu und schießt, sobald der Turm passt.
TankArena.register({
  apiVersion: 1,
  name: "Rookie",
  version: "1.0",
  create: function (ctx) {
    return function decide(s) {
      const dx = s.enemy.x - s.self.x;
      const dy = s.enemy.y - s.self.y;
      const len = Math.hypot(dx, dy) || 1;
      const aim = Math.atan2(dy, dx);
      return {
        move: {x: dx / len, y: dy / len},
        aim: aim,
        fire: Math.cos(aim - s.self.turretAngle) > 0.995
      };
    };
  }
});
