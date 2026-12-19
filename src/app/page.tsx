"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {categories,hands,names,validAnswer,type Game,type ViewRoom,type Seat} from "../game/rules";

const games=[{id:"velha" as const,title:"Jogo da Velha",desc:"Três em linha para vencer.",glyph:"×○",tag:"Estratégia"},{id:"stop" as const,title:"Stop",desc:"Pense rápido, escreva mais.",glyph:"Aa",tag:"Agilidade"},{id:"ppt" as const,title:"Pedra, Papel e Tesoura",desc:"Escolha e confie na sorte.",glyph:"✌",tag:"Clássico"}];
const icons={"Pedra":"✊","Papel":"✋","Tesoura":"✌️"};
type Session={code:string;token:string};
type ResponseData={room:ViewRoom;token?:string};
const storageKey="pedro-nice-room-v1";
function sum(nums:number[]){return nums.reduce((a,b)=>a+b,0);}
async function request(body:Record<string,unknown>,token?:string):Promise<ResponseData>{
  const response=await fetch("/api/game",{method:"POST",headers:{"Content-Type":"application/json",...(token?{"X-Game-Token":token}:{})},body:JSON.stringify(body),cache:"no-store"});
  const data=await response.json() as ResponseData & {error?:string};
  if(!response.ok)throw new Error(data.error||"Não foi possível conectar.");
  return data;
}
function Mark({seat}:{seat:Seat}){return <span className={"mark mark-"+seat}>{seat===0?"×":"○"}</span>;}
function Player({seat,active,mine,joined,score,unit}:{seat:Seat;active:boolean;mine:boolean;joined:boolean;score:number;unit:string}){
  return <div className={`player player-${seat} ${active?"active":""}`}>
    <div className="player-avatar"><Mark seat={seat}/></div><div className="player-info"><div className="player-name">{names[seat]} {mine&&<span className="you">VOCÊ</span>}</div><span className="player-status"><i className={joined?"online":""}/>{joined?"Na sala":"Aguardando"}</span></div>
    <div className="player-score"><b>{score}</b><small>{unit}</small></div>
  </div>;
}
function GamePreview({game}:{game:Game}){
  if(game==="velha")return <div className="mini-grid">{["×","","○","","×","","○","","×"].map((v,i)=><span key={i} className={v==="×"?"lime":v==="○"?"pink":""}>{v}</span>)}</div>;
  if(game==="stop")return <div className="mini-stop"><span>LETRA DA VEZ</span><strong>M</strong><div><i/> <i/> <i/></div></div>;
  return <div className="mini-ppt"><span>✊</span><span>✋</span><span>✌️</span></div>;
}
export default function Home(){
  const [room,setRoom]=useState<ViewRoom|null>(null);
  const [session,setSession]=useState<Session|null>(null);
  const [code,setCode]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [connected,setConnected]=useState(true);
  const [copied,setCopied]=useState(false);
  const [draft,setDraft]=useState<string[]>(categories.map(()=>""));
  const [clock,setClock]=useState(Date.now());
  const clockOffset=useRef(0);
  const sessionRef=useRef<Session|null>(null);
  const draftRef=useRef(draft);
  const seqRef=useRef(0);
  const roundRef=useRef("");
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const mounted=useRef(false);
  const accept=useCallback((r:ViewRoom)=>{
    if(sessionRef.current&&sessionRef.current.code!==r.code)return;
    clockOffset.current=r.serverTime-Date.now();
    setRoom(old=>old?.code===r.code&&old.revision>r.revision?old:r);
    setConnected(true);
  },[]);
  const activate=useCallback((data:ResponseData,token:string)=>{
    const s={code:data.room.code,token};sessionRef.current=s;clockOffset.current=data.room.serverTime-Date.now();
    sessionStorage.setItem(storageKey,JSON.stringify(s));setSession(s);setRoom(data.room);setError("");setConnected(true);
    const url=new URL(window.location.href);url.searchParams.set("sala",s.code);history.replaceState(null,"",url);
  },[]);
  useEffect(()=>{
    if(mounted.current)return;mounted.current=true;
    const invite=new URLSearchParams(location.search).get("sala")?.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,8)||"";
    setCode(invite);
    try{
      const saved=JSON.parse(sessionStorage.getItem(storageKey)||"null") as Session|null;
      if(saved?.code&&saved?.token&&(!invite||invite===saved.code)){
        setBusy(true);
        request({action:"read",code:saved.code},saved.token).then(data=>activate(data,saved.token)).catch(()=>sessionStorage.removeItem(storageKey)).finally(()=>setBusy(false));
      }
    }catch{}
  },[activate]);
  useEffect(()=>{
    if(!session)return;
    let stopped=false,inflight=false;
    const poll=async()=>{
      if(inflight)return;inflight=true;
      try{const data=await request({action:"read",code:session.code},session.token);if(!stopped)accept(data.room);}
      catch{if(!stopped)setConnected(false);}
      finally{inflight=false;}
    };
    const id=setInterval(poll,900);return()=>{stopped=true;clearInterval(id);};
  },[session,accept]);
  useEffect(()=>{
    if(!room)return;
    const key=room.code+":"+room.stop.round+":"+room.stop.phase;
    if(key===roundRef.current)return;
    if(timer.current){clearTimeout(timer.current);timer.current=null;}
    roundRef.current=key;
    const vals=room.stop.answers[room.seat].slice();
    draftRef.current=vals;setDraft(vals);
    seqRef.current=Math.max(Date.now(),room.stop.sequences[room.seat]);
  },[room]);
  useEffect(()=>{const id=setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(id);},[]);
  const enter=async(action:"create"|"join")=>{
    if(busy)return;setBusy(true);setError("");
    try{
      const data=await request({action,...(action==="join"?{code}: {})});
      if(!data.token)throw new Error("Não foi possível iniciar a sessão.");
      activate(data,data.token);
    }catch(e){setError(e instanceof Error?e.message:"Erro de conexão.");}
    finally{setBusy(false);}
  };
  const act=async(action:string,extra:Record<string,unknown>={},silent=false)=>{
    const s=sessionRef.current;if(!s)return;
    if(!silent){setBusy(true);setError("");}
    try{const data=await request({action,code:s.code,...extra},s.token);if(sessionRef.current===s)accept(data.room);}
    catch(e){if(!silent)setError(e instanceof Error?e.message:"Erro de conexão.");else setConnected(false);}
    finally{if(!silent)setBusy(false);}
  };
  const changeAnswer=(i:number,value:string)=>{
    if(!room||room.stop.phase!=="playing")return;
    const vals=draftRef.current.slice();vals[i]=value;draftRef.current=vals;setDraft(vals);
    const seq=++seqRef.current,round=room.stop.round;
    if(timer.current)clearTimeout(timer.current);
    timer.current=setTimeout(()=>{timer.current=null;void act("draft",{answers:vals,seq,round},true);},140);
  };
  const callStop=()=>{
    if(!room)return;
    if(timer.current)clearTimeout(timer.current);timer.current=null;
    void act("stopCall",{answers:draftRef.current,seq:++seqRef.current,round:room.stop.round});
  };
  const copyInvite=async()=>{
    if(!room)return;
    const url=new URL(window.location.href);url.searchParams.set("sala",room.code);
    try{await navigator.clipboard.writeText(url.toString());setCopied(true);setTimeout(()=>setCopied(false),2200);}
    catch{setError("Copie o link da barra do navegador para compartilhar a sala.");}
  };
  const leave=()=>{
    if(!window.confirm("Sair da sala? Para jogar novamente, vocês poderão criar uma nova sala."))return;
    if(timer.current)clearTimeout(timer.current);
    sessionStorage.removeItem(storageKey);sessionRef.current=null;setSession(null);setRoom(null);setCode("");setError("");setBusy(false);setConnected(true);
    const url=new URL(window.location.href);url.searchParams.delete("sala");history.replaceState(null,"",url);
  };
  const title=games.find(g=>g.id===room?.game)?.title;
  const t=room?.ttt,s=room?.stop,p=room?.ppt;
  const secs=s?Math.max(0,Math.ceil((s.deadline-clock-clockOffset.current)/1000)):0;
  const scoreboard=room?(room.game==="velha"?room.ttt.score:room.game==="stop"?room.stop.totals:room.ppt.score):[0,0];
  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="logo"><span>+</span><span>••</span></div><div><strong>Pedro<span className="brand-amp"> & </span>Nice</strong><small>GAME ROOM</small></div></div>
      <div className="top-right">{room?<><div className="connection"><i className={connected?"online":""}/>{connected?"Conectado":"Reconectando"}</div><button className="subtle" onClick={leave}>Sair da sala</button></>:<span className="connection"><i className="online"/>Multiplayer online</span>}</div>
    </header>
    {!room?<main className="landing">
      <section className="welcome">
        <div className="welcome-copy">
          <p className="eyebrow">FEITO PARA VOCÊS DOIS</p>
          <h1>Melhor<br/>quando é <em>a dois.</em></h1>
          <p>Pedro e Nice, a disputa está aberta. Criem uma sala, compartilhem o link e joguem juntos de qualquer lugar.</p>
          <div className="duo"><div className="duo-avatar pedro">P</div><div className="duo-avatar nice">N</div><span>Pedro <b>×</b> Nice</span></div>
        </div>
        <div className="room-card">
          <div className="room-graphic"><div className="orb orb-one">×</div><div className="orb orb-two">○</div><span className="mini-star">✦</span></div>
          <h2>{code?"Entre na sala":"Comecem a jogar"}</h2>
          <button className="primary big" disabled={busy} onClick={()=>enter("create")}>{busy?"Conectando…":"Criar nova sala"} <span>+</span></button>
          <div className="or"><span/> ou entre com um código <span/></div>
          <form onSubmit={e=>{e.preventDefault();void enter("join");}} className="join-form">
            <input autoComplete="off" spellCheck={false} aria-label="Código da sala" placeholder="CÓDIGO" maxLength={8} value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))}/>
            <button className="secondary" type="submit" disabled={busy||code.length!==8}>Entrar</button>
          </form>
          <p className="note">A primeira pessoa cria a sala como Pedro; a segunda entra como Nice.</p>
          {error&&<div className="error" role="alert">{error}</div>}
        </div>
      </section>
      <section className="catalog"><div className="section-heading"><h2>Escolham o desafio</h2><span>3 jogos para dois</span></div><div className="game-cards">{games.map(g=><article key={g.id} className={"catalog-card catalog-"+g.id}><GamePreview game={g.id}/><div><span className="game-tag">{g.tag}</span><h3>{g.title}</h3><p>{g.desc}</p></div></article>)}</div></section>
      <footer>Pedro & Nice <span>♥</span> Jogo a dois.</footer>
    </main>:<main className="room-layout">
      <aside className="sidebar">
        <div className="room-id"><span>SUA SALA</span><strong>{room.code.slice(0,4)}<i/> {room.code.slice(4)}</strong><button className="copy-btn" onClick={copyInvite}>{copied?"Link copiado!":"Copiar link de convite"} <span>{copied?"✓":"⧉"}</span></button></div>
        <div className="game-nav"><h2>Jogos</h2>{games.map(g=><button key={g.id} disabled={busy} onClick={()=>act("select",{game:g.id})} className={`nav-game ${room.game===g.id?"selected":""}`}><span className={"game-icon icon-"+g.id}>{g.glyph}</span><span><strong>{g.title}</strong><small>{g.tag}</small></span>{room.game===g.id&&<i/>}</button>)}</div>
        <div className="side-note"><span>♥</span><p>Uma sala, dois jogadores e muita diversão.</p></div>
      </aside>
      <section className="play-area">
        <div className="play-heading"><div><span className="eyebrow">PEDRO VS. NICE</span><h1>{title}</h1></div><div className="round-label">RODADA <b>{room.game==="velha"?t!.round:room.game==="stop"?Math.max(1,s!.round):p!.round}</b></div></div>
        <div className="players">
          <Player seat={0} joined={true} active={room.game==="velha"&&t!.winner===null&&t!.turn===0&&room.joined} mine={room.seat===0} score={scoreboard[0]} unit={room.game==="stop"?"PONTOS":"VITÓRIAS"}/>
          <span className="versus">VS</span>
          <Player seat={1} joined={room.joined} active={room.game==="velha"&&t!.winner===null&&t!.turn===1&&room.joined} mine={room.seat===1} score={scoreboard[1]} unit={room.game==="stop"?"PONTOS":"VITÓRIAS"}/>
        </div>
        {!room.joined&&<div className="waiting"><div className="pulse"/><div><strong>Esperando a Nice entrar</strong><p>Compartilhe o link de convite com ela. A partida começa assim que ela se conectar.</p></div><button className="secondary" onClick={copyInvite}>{copied?"Copiado!":"Convidar Nice"}</button></div>}
        {error&&<div className="error" role="alert">{error}</div>}
        {room.game==="velha"&&t&&<div className="game-panel ttt-panel">
          <div className="game-status"><span className="status-symbol">{t.winner==="draw"?"↔":t.winner!==null?"✦":<Mark seat={t.turn}/>}</span><div><h2>{!room.joined?"Prontos para jogar?":t.winner==="draw"?"Deu velha!":t.winner!==null?names[t.winner]+" venceu!":t.turn===room.seat?"É a sua vez!":`Vez de ${names[t.turn]}`}</h2><p>{t.winner!==null?"Joguem novamente para desempatar o placar.":"Faça três símbolos em linha para vencer."}</p></div></div>
          <div className="board" aria-label="Tabuleiro do Jogo da Velha">{t.board.map((cell,i)=><button key={i} aria-label={`Casa ${i+1}: ${cell===null?"vazia":names[cell]}`} disabled={busy||!room.joined||t.winner!==null||cell!==null||t.turn!==room.seat} className={`cell ${cell!==null?"filled":""} ${t.line.includes(i)?"winning":""}`} onClick={()=>act("move",{index:i})}>{cell===null?<span className="ghost-mark">{room.seat===0?"×":"○"}</span>:<Mark seat={cell}/>}</button>)}</div>
          <div className="game-bottom"><span>Empates: <b>{t.draws}</b></span>{t.winner!==null&&<button className="primary" disabled={busy} onClick={()=>act("tttNext")}>Nova rodada</button>}</div>
        </div>}
        {room.game==="stop"&&s&&<div className="game-panel stop-panel">
          {s.phase==="idle"?<div className="start-game"><div className="letter-tile">Aa</div><h2>Preparados para o Stop?</h2><p>Uma letra aleatória, seis categorias e 90 segundos para responder. Quem preencher todas as categorias primeiro pode dar STOP.</p><button className="primary big" disabled={!room.joined||busy} onClick={()=>act("stopStart")}>Começar rodada</button></div>
          :s.phase==="playing"?<>
            <div className="stop-head"><div className="letter-tile">{s.letter}</div><div><h2>Letra {s.letter}</h2><p>Preencha as categorias antes que o tempo acabe.</p></div><div className={"countdown "+(secs<=15?"urgent":"")}><span>TEMPO</span><b>{Math.floor(secs/60)}:{String(secs%60).padStart(2,"0")}</b></div></div>
            <div className="time-track"><div style={{width:Math.min(100,secs/90*100)+"%"}}/></div>
            <div className="answer-grid">{categories.map((cat,i)=><label key={cat}><span>{cat}</span><input maxLength={80} disabled={secs===0} value={draft[i]??""} onChange={e=>changeAnswer(i,e.target.value)} placeholder={`Começa com ${s.letter}...`} autoComplete="off" className={draft[i]&&validAnswer(draft[i],s.letter)?"valid":""}/></label>)}</div>
            <div className="stop-actions"><span>{draft.filter(x=>validAnswer(x,s.letter)).length} de {categories.length} categorias preenchidas</span><button className="stop-button" disabled={busy||!draft.every(x=>validAnswer(x,s.letter))||secs===0} onClick={callStop}>STOP!</button></div>
          </>:<>
            <div className="stop-head"><div className="letter-tile">{s.letter}</div><div><h2>{s.phase==="done"?"Rodada concluída!":s.stoppedBy!==null?`${names[s.stoppedBy]} deu STOP!`:"Tempo esgotado!"}</h2><p>{s.phase==="review"?"Confiram as respostas. Marque como inválida qualquer resposta incorreta do outro jogador.":"Os pontos foram adicionados ao placar."}</p></div></div>
            <div className="review-table"><div className="review-row review-header"><span>Categoria</span><strong className="lime">Pedro</strong><strong className="pink">Nice</strong></div>
            {categories.map((cat,i)=><div className="review-row" key={cat}><span>{cat}</span>{([0,1] as const).map(j=><div className={"review-cell "+(s.invalid[j][i]?"invalid":"")} key={j}><div><b>{s.answers[j][i]||"—"}</b><small>{s.points[j][i]} pts</small></div>{s.phase==="review"&&j!==room.seat&&!s.confirmed[room.seat]&&s.answers[j][i]&&<button aria-label={`${s.invalid[j][i]?"Restaurar":"Invalidar"} resposta de ${names[j]} em ${cat}`} title={s.invalid[j][i]?"Restaurar":"Marcar inválida"} className="invalid-btn" onClick={()=>act("invalid",{index:i})}>{s.invalid[j][i]?"↺":"×"}</button>}</div>)}</div>)}
            <div className="review-row review-total"><span>Total</span><b className="lime">{sum(s.points[0])} pts</b><b className="pink">{sum(s.points[1])} pts</b></div></div>
            <p className="review-note">10 pontos por resposta válida e única, 5 para respostas iguais e 0 para respostas inválidas.</p>
            <div className="stop-actions">{s.phase==="review"?<><span>{s.confirmed.filter(Boolean).length}/2 jogadores confirmaram</span><button className="primary" disabled={busy||s.confirmed[room.seat]} onClick={()=>act("confirm")}>{s.confirmed[room.seat]?"Aguardando confirmação":"Confirmar respostas"}</button></>:<button className="primary" disabled={busy} onClick={()=>act("stopStart")}>Próxima letra</button>}</div>
          </>}
        </div>}
        {room.game==="ppt"&&p&&<div className="game-panel ppt-panel">
          <div className="game-status"><span className="status-symbol">✦</span><div><h2>{p.winner==="draw"?"Empate!":p.winner!==null?`${names[p.winner]} venceu!`:room.chosen[room.seat]?"Escolha registrada!":"Qual é a sua jogada?"}</h2><p>{p.winner!==null?"O resultado está revelado.":room.chosen[room.seat]?"Aguardando o outro jogador.":"As escolhas ficam escondidas até os dois jogarem."}</p></div></div>
          {p.winner!==null?<div className="reveal"><div><span>{icons[p.choices[0]!]}</span><b>Pedro</b><p>{p.choices[0]}</p></div><strong>VS</strong><div><span>{icons[p.choices[1]!]}</span><b>Nice</b><p>{p.choices[1]}</p></div></div>:<div className="hand-grid">{hands.map(h=><button key={h} className={p.choices[room.seat]===h?"chosen":""} disabled={!room.joined||busy||room.chosen[room.seat]} onClick={()=>act("hand",{hand:h})}><span>{icons[h]}</span><b>{h}</b></button>)}</div>}
          <div className="game-bottom"><span>Empates: <b>{p.draws}</b></span>{p.winner!==null&&<button className="primary" disabled={busy} onClick={()=>act("pptNext")}>Nova rodada</button>}</div>
        </div>}
      </section>
    </main>}
  </div>;
}
