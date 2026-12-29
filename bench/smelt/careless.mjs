// A player that does not know the way in Smelt: it swings the finger from the lit heart to the next ring, and rests.
// It shows if a careless person gets stuck. node bench/smelt/careless.mjs <first seed> <last seed> <width> <height>
import {readFileSync} from "node:fs";import {loadGame} from "../../host/wasm.js"
const [a,b,W,H]=process.argv.slice(2).map(Number), out=[]
for(let s=a;s<=b;s++){const g=await loadGame(readFileSync("dist/smelt/game.wasm"),()=>{});g.open(s,2,[W,H,1,0,0,0,0]);g.step(60)
 const cell=Math.max(Math.min(H/240,W/150),W/1000,H/1000);let n=0,st=JSON.parse(g.state()),leg=0,at=[]
 while(!st.won&&n<14400){const k=n%230,t=Math.min(1,k/200),down=k<200
  const x=st.from[0]+(st.to[0]-st.from[0])*t+Math.sin(n*.09+s)*22*(1-Math.abs(2*t-1)*.5), y=st.from[1]-20+(st.to[1]+20-st.from[1]+20)*t
  g.pointer(1,.5+(x-st.x)*cell/W,.5-(y-st.y)*cell/H+44/H,W,H,down);g.step(5);n+=5
  st=JSON.parse(g.state());if(st.stage!==leg){leg=st.stage;at.push((n/60).toFixed(0))}}
 out.push(`${s}: ${st.won?"won":"STUCK "+st.stage+" "+st.gold} ${at}`)}
console.log(out.join("\n"))
