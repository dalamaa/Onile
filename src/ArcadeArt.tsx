import type { ReactNode } from "react";
import type { GameKey } from "./lib/referee";

type PersonProps = { x: number; y: number; skin: string; shirt: string; hair: string; style?: "curls" | "braids" | "cap" | "swoop"; flip?: boolean; happy?: boolean; arm?: "up" | "out" | "down" };

function Person({ x, y, skin, shirt, hair, style = "curls", flip = false, happy = true, arm = "out" }: PersonProps) {
  return <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} stroke="#382218" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="0" cy="151" rx="69" ry="12" fill="#382218" opacity=".18" stroke="none" />
    <path d="M-24 113l-9 35h24l12-30M22 113l10 35h24l-10-39" fill="#382218" />
    <path d="M-42 61q42-24 84 0l12 59q-50 22-108 0z" fill={shirt} />
    <path d="M-42 68q-15 4-26 22l-18-6-7 14q19 17 35 11l30-27" fill={skin} />
    <path d={arm === "up" ? "M42 70q13-16 24-37l4-26 17 4q13 47-19 83L43 85" : arm === "down" ? "M42 71q15 26 13 50l14 14-8 12q-32-15-39-65" : "M42 70q17 7 29 25l18-8 8 15q-27 26-44 11L28 84"} fill={skin} />
    <path d="M-12 49v21q11 12 24 0V49" fill={skin} />
    <ellipse cy="3" rx="37" ry="45" fill={skin} />
    {style === "curls" && <g fill={hair}><circle cx="-30" cy="-31" r="16"/><circle cx="-13" cy="-43" r="18"/><circle cx="7" cy="-46" r="19"/><circle cx="27" cy="-34" r="17"/><path d="M-38-23q13-21 40-13 24-12 37 14v-21q-42-43-78 1z"/></g>}
    {style === "braids" && <g fill={hair}><path d="M-37-17q-5-46 28-52 34-10 48 26l-3 28q-10-11-10-28-17 22-59 15z"/><path d="M-33-26q-12 28-7 61l-8 12q-17-33-7-72M31-25q15 25 13 57l8 10q16-36 2-70"/></g>}
    {style === "cap" && <g fill={hair}><path d="M-36-22q2-42 37-42 36 0 37 42z"/><path d="M-39-27q-4-26 25-35 34-13 56 15l-2 13-76 8z" fill="#F4C542"/><path d="M8-31q40-4 58 7-13 12-47 10" fill="#F4C542"/></g>}
    {style === "swoop" && <path d="M-38-11q-8-51 23-61 41-17 56 35 0 9-7 15-16-9-12-25-18 27-58 35z" fill={hair}/>}
    <path d="M-17 2h7M13 2h7" fill="none" strokeWidth="4" />
    <path d={happy ? "M-9 22q10 12 21 0" : "M-10 24q12-8 23 0"} fill="none" strokeWidth="3" />
    <path d="M-33 11l-7-3M34 11l7-3" fill="none" stroke="#C9362B" strokeWidth="2" />
    <path d="M-36 84q39 16 72 0" fill="none" stroke="#FFF0D0" strokeWidth="3" opacity=".65" />
  </g>;
}

function Burst({ children, tone = "#F4C542" }: { children?: ReactNode; tone?: string }) {
  return <g><path d="M250 6l24 39 49-27 4 52 58-8-19 50 53 20-41 35 29 45-55 11 4 54-50-24-28 47-29-44-48 25-4-55-55-6 29-45-42-37 51-20-19-50 56 8 5-52 48 26z" fill={tone} stroke="#382218" strokeWidth="5" strokeLinejoin="round" />{children}</g>;
}

export function SceneArt({ scene }: { scene: number }) {
  const labels = ["Two friends face off", "Friends at a party", "Friends laughing at game night", "A player feeling lucky", "Two friends challenge each other"];
  return <svg className="scene-art" viewBox="0 0 500 310" role="img" aria-label={labels[scene]} xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id={`dots-${scene}`} width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="#382218" opacity=".18" /></pattern></defs>
    <rect width="500" height="310" rx="18" fill={scene === 1 ? "#F4C542" : scene === 2 ? "#E9AE77" : scene === 3 ? "#D99432" : scene === 4 ? "#C9362B" : "#F4C542"}/>
    <rect width="500" height="310" rx="18" fill={`url(#dots-${scene})`} />
    <circle cx="250" cy="155" r="123" fill="#FFF0D0" stroke="#382218" strokeWidth="5" />
    <g stroke="#382218" strokeWidth="5" strokeLinecap="round"><path d="M31 49l24 8M460 37l-20 15M38 250l22-9M450 257l-24-11"/><path d="M70 25l9 18M429 23l-11 22M40 148l26 1M457 148l24-2"/></g>
    {scene === 0 && <><Person x={176} y={84} skin="#8E4F33" shirt="#C9362B" hair="#25140F" style="curls" happy arm="up"/><Person x={324} y={88} skin="#E6A870" shirt="#4A8D77" hair="#4B251D" style="swoop" flip happy={false}/><path d="M223 178l23-18-4-27 25 20 26-11-8 29 24 17-31 3-9 24-17-24z" fill="#FFF0D0" stroke="#382218" strokeWidth="4"/></>}
    {scene === 1 && <><path d="M115 74l10 20m267-24-12 24M70 133l20 2m322-5 22-4" stroke="#C9362B" strokeWidth="5"/><Person x={142} y={97} skin="#71412D" shirt="#F2E8CA" hair="#25140F" style="braids" arm="up"/><Person x={255} y={80} skin="#C98558" shirt="#C9362B" hair="#25140F" style="cap" arm="up"/><Person x={370} y={102} skin="#E5A778" shirt="#476B8A" hair="#3D2520" style="swoop" flip arm="up"/><g fill="#C9362B" stroke="#382218" strokeWidth="3"><path d="M70 62l15 5-11 14z"/><path d="M407 63l16 4-12 13z"/><circle cx="438" cy="203" r="7"/><circle cx="69" cy="204" r="6"/></g></>}
    {scene === 2 && <><path d="M70 244q180-55 365 0v75H70z" fill="#8F5639" stroke="#382218" strokeWidth="5"/><Person x={141} y={90} skin="#9E5E3D" shirt="#476B8A" hair="#211710" style="curls"/><Person x={265} y={71} skin="#E1A574" shirt="#C9362B" hair="#4D2719" style="braids" arm="up"/><Person x={385} y={93} skin="#72442E" shirt="#FFF0D0" hair="#1D1512" style="cap" flip/><g fill="#FFF0D0" stroke="#382218" strokeWidth="3"><path d="M195 225l35-8 12 30-38 5z"/><path d="M270 226l34-6 10 29-37 2z"/></g></>}
    {scene === 3 && <><Burst tone="#F4C542"/><Person x={250} y={72} skin="#8D5638" shirt="#C9362B" hair="#241913" style="braids" arm="up"/><path d="M105 151l-25-18m28 51-29 4m321-41 26-20m-30 57 31 8" stroke="#382218" strokeWidth="5"/><g fill="#FFF0D0" stroke="#382218" strokeWidth="3"><path d="M107 56l5 13 15 1-12 9 4 14-12-8-12 9 4-16-11-9 15-1z"/><path d="M408 50l5 13 15 1-12 9 4 14-12-8-12 9 4-16-11-9 15-1z"/></g></>}
    {scene === 4 && <><Person x={172} y={85} skin="#9B5A3C" shirt="#F4C542" hair="#241913" style="cap" arm="out"/><Person x={329} y={85} skin="#D89767" shirt="#FFF0D0" hair="#3D211A" style="curls" flip arm="out"/><path d="M247 133l-17 37h25l-11 38 35-50h-24l17-25z" fill="#F4C542" stroke="#382218" strokeWidth="4"/><path d="M49 150l32-12m370 3 30 12" stroke="#FFF0D0" strokeWidth="6"/></>}
  </svg>;
}

export function MascotArt({ small = false }: { small?: boolean }) {
  return <svg className={small ? "mascot-art small" : "mascot-art"} viewBox="0 0 300 300" role="img" aria-label="Onile, the friendly arcade housekeeper" xmlns="http://www.w3.org/2000/svg">
    <circle cx="150" cy="145" r="132" fill="#F4C542" stroke="#382218" strokeWidth="6"/><circle cx="150" cy="145" r="119" fill="none" stroke="#FFF0D0" strokeWidth="4" strokeDasharray="4 10"/>
    <ellipse cx="150" cy="277" rx="79" ry="11" fill="#382218" opacity=".18"/>
    <path d="M101 215l-12 45h33l15-33m40-12 15 45h30l-22-50" fill="#382218" stroke="#382218" strokeWidth="5" strokeLinejoin="round"/>
    <path d="M99 164q51-23 102 0l15 72q-62 27-133 0z" fill="#C9362B" stroke="#382218" strokeWidth="6"/>
    <path d="M95 172q-36 4-44 40l22 9q8-25 32-26m103-22q31 8 40 34l-21 10q-9-23-30-25" fill="#B96F47" stroke="#382218" strokeWidth="5"/>
    <path d="M120 156v22q29 19 59 0v-22" fill="#B96F47" stroke="#382218" strokeWidth="5"/>
    <ellipse cx="150" cy="125" rx="58" ry="66" fill="#B96F47" stroke="#382218" strokeWidth="6"/>
    <path d="M91 121q-3-56 50-67 61-8 68 48-28 2-42-21-18 31-70 28z" fill="#382218" stroke="#382218" strokeWidth="6"/>
    <path d="M110 115l23-7m34 0 24 8" stroke="#382218" strokeWidth="8" strokeLinecap="round"/><circle cx="126" cy="129" r="4" fill="#382218"/><circle cx="175" cy="129" r="4" fill="#382218"/>
    <path d="M135 155q17 14 33 0" fill="none" stroke="#382218" strokeWidth="5" strokeLinecap="round"/><path d="M146 133l-6 13h13" fill="none" stroke="#382218" strokeWidth="3"/>
    <path d="M118 198l32 27 33-27-11-14-22 15-22-15z" fill="#FFF0D0" stroke="#382218" strokeWidth="4"/><path d="M150 202v24" stroke="#382218" strokeWidth="4"/>
    <circle cx="210" cy="210" r="20" fill="#F4C542" stroke="#382218" strokeWidth="4"/><path d="M202 210l6 6 12-14" fill="none" stroke="#382218" strokeWidth="4" strokeLinecap="round"/>
  </svg>;
}

export function GameCover({ game }: { game: GameKey }) {
  const title = { exact: "Ten numbered tiles and a hidden target", closest: "Numbers bursting around a central 57", "higher-lower": "The number 50 between up and down arrows", dice: "Two tumbling dice" }[game];
  return <svg className={`cover-art cover-${game}`} viewBox="0 0 420 225" role="img" aria-label={`Illustration: ${title}`} xmlns="http://www.w3.org/2000/svg">
    <rect width="420" height="225" rx="15" fill={game === "dice" ? "#C9362B" : game === "closest" ? "#E9AE77" : game === "higher-lower" ? "#D99432" : "#F4C542"}/>
    <g fill="none" stroke="#382218" strokeWidth="4" strokeLinecap="round"><path d="M15 35l26 9M389 22l-23 13M29 192l25-9M394 188l-25-11"/><path d="M208 4v15M209 205v15"/></g>
    {game === "exact" && <><g transform="translate(35 40)" fontFamily="Trebuchet MS, sans-serif" fontWeight="900" textAnchor="middle">{Array.from({length:10},(_,i)=> <g key={i} transform={`translate(${(i%5)*70} ${Math.floor(i/5)*69}) rotate(${i%2 ? 3 : -3} 28 28)`}><rect width="59" height="57" rx="8" fill={i===5 ? "#C9362B" : "#FFF0D0"} stroke="#382218" strokeWidth="4"/><text x="29" y="40" fill={i===5 ? "#FFF0D0" : "#382218"} fontSize="29">{i===5 ? "?" : 22+i}</text></g>)}</g><path d="M357 74l29-27m-15 49 28-6" stroke="#382218" strokeWidth="4"/></>}
    {game === "closest" && <><Burst tone="#F4C542"/><g fontFamily="Trebuchet MS, sans-serif" fontWeight="900" fill="#382218" stroke="#382218" strokeLinejoin="round"><text x="137" y="165" fontSize="118" fill="#FFF0D0" strokeWidth="5">57</text><text x="50" y="74" fontSize="32" transform="rotate(-14 50 74)">12</text><text x="312" y="64" fontSize="32" transform="rotate(13 312 64)">49</text><text x="38" y="190" fontSize="34" transform="rotate(11 38 190)">63</text><text x="326" y="187" fontSize="35" transform="rotate(-10 326 187)">88</text><text x="293" y="213" fontSize="21">31</text></g></>}
    {game === "higher-lower" && <><path d="M52 182V66L24 95m28-29 28 29M368 54v116l-28-29m28 29 28-29" fill="none" stroke="#382218" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round"/><path d="M52 182V66L24 95m28-29 28 29" fill="none" stroke="#C9362B" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/><path d="M368 54v116l-28-29m28 29 28-29" fill="none" stroke="#FFF0D0" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/><circle cx="210" cy="112" r="83" fill="#F4C542" stroke="#382218" strokeWidth="7"/><text x="210" y="145" textAnchor="middle" fill="#382218" fontFamily="Trebuchet MS, sans-serif" fontSize="103" fontWeight="900">50</text></>}
    {game === "dice" && <><Burst tone="#F4C542"/><g stroke="#382218" strokeWidth="6" strokeLinejoin="round"><g transform="translate(69 66) rotate(-17 68 62)"><rect x="8" y="8" width="116" height="116" rx="17" fill="#FFF0D0"/><g fill="#C9362B" stroke="none"><circle cx="41" cy="40" r="9"/><circle cx="91" cy="40" r="9"/><circle cx="66" cy="66" r="9"/><circle cx="41" cy="91" r="9"/><circle cx="91" cy="91" r="9"/></g></g><g transform="translate(225 60) rotate(16 65 63)"><rect x="7" y="8" width="116" height="116" rx="17" fill="#FFF0D0"/><g fill="#C9362B" stroke="none"><circle cx="41" cy="40" r="9"/><circle cx="91" cy="40" r="9"/><circle cx="41" cy="91" r="9"/><circle cx="91" cy="91" r="9"/></g></g></g><path d="M25 48l34 18M27 139l27-5m330-87 25-18m-17 120 27 9" stroke="#FFF0D0" strokeWidth="5" strokeLinecap="round"/></>}
  </svg>;
}
