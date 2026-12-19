export type Seat = 0 | 1;
export type Game = "velha" | "stop" | "ppt";
export const names = ["Pedro", "Nice"] as const;
export const categories = ["Nome", "Animal", "Cidade ou país", "Fruta", "Objeto", "Profissão"];
export const hands = ["Pedra", "Papel", "Tesoura"] as const;
export type Hand = typeof hands[number];
export type TTT = { board: (Seat|null)[]; turn: Seat; starter: Seat; winner: Seat|"draw"|null; line:number[]; score:number[]; draws:number; round:number };
export type Stop = { round:number; phase:"idle"|"playing"|"review"|"done"; letter:string; deadline:number; answers:string[][]; sequences:number[]; invalid:boolean[][]; confirmed:boolean[]; totals:number[]; points:number[][]; stoppedBy:Seat|null };
export type PPT = { round:number; choices:(Hand|null)[]; winner:Seat|"draw"|null; score:number[]; draws:number };
export type Room = { code:string; tokens:[string,string|null]; game:Game; ttt:TTT; stop:Stop; ppt:PPT; createdAt:number };
const emptyAnswers = () => Array.from({length:2},()=>categories.map(()=> ""));
const emptyFlags = () => Array.from({length:2},()=>categories.map(()=>false));
const emptyPoints = () => Array.from({length:2},()=>categories.map(()=>0));
export function newRoom(code:string, token:string): Room {
  return {code,tokens:[token,null],game:"velha",createdAt:Date.now(),
  ttt:{board:Array(9).fill(null),turn:0,starter:0,winner:null,line:[],score:[0,0],draws:0,round:1},
  stop:{round:0,phase:"idle",letter:"",deadline:0,answers:emptyAnswers(),sequences:[0,0],invalid:emptyFlags(),confirmed:[false,false],totals:[0,0],points:emptyPoints(),stoppedBy:null},
  ppt:{round:1,choices:[null,null],winner:null,score:[0,0],draws:0}};
}
export function normalized(s:string){return s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ");}
export function validAnswer(s:string,letter:string){return normalized(s).startsWith(letter)&&normalized(s).length>0;}
export function points(stop:Stop){
  return [0,1].map(p=>categories.map((_,i)=>{
    const a=stop.answers[p][i], b=stop.answers[1-p][i];
    if(stop.invalid[p][i]||!validAnswer(a,stop.letter))return 0;
    return !stop.invalid[1-p][i]&&validAnswer(b,stop.letter)&&normalized(a)===normalized(b)?5:10;
  }));
}
export function expire(room:Room,now=Date.now()){
  if(room.stop.phase==="playing" && now>=room.stop.deadline){room.stop.phase="review";room.stop.points=points(room.stop);return true;}
  return false;
}
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function cleanAnswers(value:unknown):string[]{
  if(!Array.isArray(value)||value.length!==categories.length||value.some(x=>typeof x!=="string"))throw new Error("Respostas inválidas.");
  return value.map(x=>x.slice(0,80));
}
export function apply(room:Room,seat:Seat,body:Record<string,unknown>,now=Date.now()){
  const action=body.action;
  expire(room,now);
  if(action==="read")return;
  if(action==="select"){
    if(!["velha","stop","ppt"].includes(String(body.game)))throw new Error("Jogo inválido.");
    room.game=body.game as Game;return;
  }
  if(!room.tokens[1])throw new Error("Espere a Nice entrar na sala.");
  const t=room.ttt, s=room.stop, p=room.ppt;
  const other=(1-seat) as Seat;
  if(action==="move"){
    const i=body.index;
    if(typeof i!=="number"||!Number.isInteger(i)||i<0||i>8||t.board[i]!==null||t.winner!==null||t.turn!==seat)throw new Error("Essa jogada não está disponível.");
    t.board[i]=seat;
    const win=lines.find(x=>x.every(j=>t.board[j]===seat));
    if(win){t.winner=seat;t.line=win;t.score[seat]++;}
    else if(t.board.every(x=>x!==null)){t.winner="draw";t.draws++;}
    else t.turn=other;
  }else if(action==="tttNext"){
    if(t.winner===null)throw new Error("Termine a rodada atual.");
    t.round++;t.board=Array(9).fill(null);t.winner=null;t.line=[];t.starter=(1-t.starter) as Seat;t.turn=t.starter;
  }else if(action==="stopStart"){
    if(s.phase!=="idle"&&s.phase!=="done")throw new Error("Já existe uma rodada em andamento.");
    const abc="ABCDEFGHIJKLMNOPRSTUV".split("").filter(x=>x!==s.letter);
    s.letter=abc[Math.floor(Math.random()*abc.length)];s.round++;s.deadline=now+90000;s.phase="playing";s.answers=emptyAnswers();s.sequences=[0,0];s.invalid=emptyFlags();s.confirmed=[false,false];s.points=emptyPoints();s.stoppedBy=null;
  }else if(action==="draft"||action==="stopCall"){
    if(s.phase!=="playing"||body.round!==s.round){if(action==="draft")return;throw new Error("A rodada já terminou.");}
    const ans=cleanAnswers(body.answers);const seq=body.seq;
    if(typeof seq!=="number"||!Number.isSafeInteger(seq)||seq<0)throw new Error("Sincronização inválida.");
    if(seq>=s.sequences[seat]){s.answers[seat]=ans;s.sequences[seat]=seq;}
    if(action==="stopCall"){
      if(!s.answers[seat].every(x=>validAnswer(x,s.letter)))throw new Error("Preencha todas as categorias com a letra da rodada para dar STOP.");
      s.stoppedBy=seat;s.phase="review";s.points=points(s);
    }
  }else if(action==="invalid"){
    if(s.phase!=="review"||s.confirmed[seat])throw new Error("Você já confirmou esta revisão.");
    const i=body.index;
    if(typeof i!=="number"||!Number.isInteger(i)||i<0||i>=categories.length)throw new Error("Categoria inválida.");
    s.invalid[other][i]=!s.invalid[other][i];s.points=points(s);
  }else if(action==="confirm"){
    if(s.phase!=="review")throw new Error("A revisão não está disponível.");
    s.confirmed[seat]=true;
    if(s.confirmed.every(Boolean)){s.points=points(s);s.totals=s.totals.map((n,i)=>n+s.points[i].reduce((a,b)=>a+b,0));s.phase="done";}
  }else if(action==="hand"){
    if(!hands.includes(body.hand as Hand)||p.choices[seat]!==null||p.winner!==null)throw new Error("Escolha indisponível.");
    p.choices[seat]=body.hand as Hand;
    if(p.choices[0]&&p.choices[1]){
      const a=hands.indexOf(p.choices[0]),b=hands.indexOf(p.choices[1]);
      p.winner=a===b?"draw":((a-b+3)%3===1?0:1);
      if(p.winner==="draw")p.draws++;else p.score[p.winner]++;
    }
  }else if(action==="pptNext"){
    if(p.winner===null)throw new Error("Termine a rodada atual.");
    p.round++;p.choices=[null,null];p.winner=null;
  }else throw new Error("Ação desconhecida.");
}
export function snapshot(room:Room,seat:Seat,revision:number){
  const {tokens,...publicRoom}=room;
  const result=structuredClone(publicRoom);
  if(result.stop.phase==="playing"){result.stop.answers[1-seat]=categories.map(()=>"");result.stop.sequences[1-seat]=0;}
  const chosen=result.ppt.choices.map(x=>x!==null);
  if(result.ppt.winner===null)result.ppt.choices[1-seat]=null;
  return {...result,seat,revision,joined:!!tokens[1],chosen,serverTime:Date.now()};
}
export type ViewRoom=ReturnType<typeof snapshot>;
