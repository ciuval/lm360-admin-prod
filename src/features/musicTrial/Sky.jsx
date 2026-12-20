import React from "react";
import { qualityTone } from "../../lib/stanza360Melody.js";

const dots = Array.from({length: 136}, (_,i) => ({
  x: (Math.sin(i * 584.31) + 1) * 295, y: (Math.cos(i * 78.29) + 1) * 125,
  r: [.55, .8, 1, .6, 1.24][i%5], opacity: .25 + (i*3%7)*.09,
}));
const flare = "M0-12 Q1-1 9 0 Q1 1 0 12 Q-1 1-9 0 Q-1-1 0-12";
export function Mark() {
  return <svg viewBox="0 0 48 44" width="44" height="41" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="trial-logo"><stop stopColor="#ff879d"/><stop offset=".48" stopColor="#c5afff"/><stop offset="1" stopColor="#5be8d9"/></linearGradient>
    </defs>
    <path d="M24 39C22 35 4 25 4 14C4 3 17 1 24 11C31 1 44 3 44 14C44 25 26 35 24 39Z" stroke="url(#trial-logo)" strokeWidth="3.15" strokeLinejoin="round"/>
    <path d="M2 23H14L18 17L22 29L27 12L31 23H45" stroke="#f0f8ff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

const wave = "M-32 157 C60 174 132 22 266 90 S446 221 623 62";
const notes = [[35,141],[91,107],[148,79],[202,71],[258,86],[320,120],[375,149],[429,160],[484,151],[545,120]];
export default function Sky({ room, active }) {
  const values = [room.qualities_offered, room.qualities_sought];
  return <svg className="mt-sky" viewBox="0 0 590 250" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="mt-trace">
        <stop stopColor="#ff728f"/><stop offset=".25" stopColor="#ffa5c4"/>
        <stop offset=".48" stopColor="#86acff"/><stop offset=".72" stopColor="#67d5ff"/><stop offset="1" stopColor="#53f9da"/>
      </linearGradient>
      <radialGradient id="mt-spot">
        <stop stopColor="#faffff"/><stop offset=".11" stopColor="#c5f6ff" stopOpacity=".93"/>
        <stop offset=".36" stopColor="#76dfff" stopOpacity=".31"/><stop offset="1" stopColor="#589cff" stopOpacity="0"/>
      </radialGradient>
      <filter id="mt-blur" x="-35%" y="-85%" width="170%" height="270%">
        <feGaussianBlur stdDeviation="11"/>
      </filter>
    </defs>
    {dots.map(({x,y,r,opacity},i)=><circle key={i} cx={x} cy={y} r={r} opacity={opacity} fill="#cedcff"/>)}
    <g stroke="url(#mt-trace)">
      <path d={wave} strokeWidth="18" filter="url(#mt-blur)" opacity=".54"/>
      {Array.from({length:15},(_,i)=><path key={i} d={`M-12 ${116+i*6} C116 ${249-i*19},145 ${-94+i*18},296 110 S487 ${118+i*10},616 ${48+i*6}`}
        opacity={.09+.18*Math.sin(i/15*Math.PI)} strokeWidth=".95"/>)}
      <path d={wave} strokeWidth="1.7"/>
      <path d="M-32 87C218 381 275 -131 623 158" opacity=".34" strokeWidth="1"/>
      <path d="M0 199Q260 -72 590 99" opacity=".56" strokeDasharray="1 5" strokeLinecap="round"/>
    </g>
    {[[61,58,0.55],[272,39,1],[190,179,.75],[551,37,.58],[510,197,.45],[366,66,.42]].map(([x,y,s],i)=>
      <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
        <circle r="26" fill="url(#mt-spot)"/><path d={flare} fill="#eaffff"/>
      </g>)}
    {notes.map(([x,y],i)=>{
      const tone = qualityTone(i<5 ? "qualities_offered" : "qualities_sought",values[+(i>=5)][i%5]);
      const offset = tone ? (64-tone%128)*1.58 : 0;
      const color = i<5?"#ffb2ca":"#8affec";
      return <g key={i} transform={`translate(${x} ${y})`}>
        {tone && <path d={"M0 0V"+offset} stroke={color} opacity=".7" strokeWidth="1.2"/>}
        <g transform={`translate(0 ${offset})`}>
          <circle r={active===i?45:tone?21:8} fill="url(#mt-spot)" opacity={tone?1:.6}/>
          <circle r={active===i?10:tone?5.5:2.6} fill={tone?color:"#f0fcff"} stroke="#fff" strokeWidth={tone?1.6:.6}/>
          {active===i&&<path d={flare} transform="scale(2)" fill="white"/>}
        </g>
      </g>;
    })}
  </svg>;
}
