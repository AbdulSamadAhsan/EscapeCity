// The optional room service never receives game saves, money, or personal data.
// No requests are made until a driver deliberately creates or joins a room.
(function () {
  'use strict';
  const modes = {drive:'Free drive', race:'Time trial', relay:'Relay delivery', park:'Precision parking'};
  const signals=['Ready!', 'Follow me', 'Your turn', 'Good drive!', 'Taking a break'];
  const preview=location.hostname.endsWith('.vercel.app');
  const route=preview?'/api/room':'/_city/v1';
  let pose, token, room, timer, busy=false, version=0, pending, current, message='', fails=0;
  let fleet = [];
  const notice = s => window.cityNotice?.(s);
  const refresh = () => window.cityRefresh?.();
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const escape = value => String(value).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const button = (op,label) => '<button type="button" data-action="net:'+op+'">'+label+'</button>';
  const group = (...items) => '<div style="display:flex;align-items:center;gap:.55em;flex-wrap:wrap;margin:.55em 0">'+items.join('')+'</div>';
  const timed = duration => (duration/1000).toFixed(2)+' s';

  function menu() {
    const r=room;
    const label='<div role="status" style="color:var(--gold)">'+escape(message)+'</div>';
    if (!r) return '<section><h3>Private drive</h3><p>Invite up to five friends. Share in-game vehicle movement and event results. '+(preview?'Rooms are temporary and may reset when the server restarts.':'Use the included City Life server on the same address.')+'</p>'+
      label+group(button('create','Create room'),
      '<input type="text" id="city-invite-code" aria-label="Room code" placeholder="Room code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="9" style="padding:.55em;width:10em;border-radius:.5em;outline-offset:2px;border:1px solid var(--cyan);background:#211835;color:white;font:inherit;text-transform:uppercase;user-select:text;-webkit-user-select:text">',
      button('join','Join'))+'</section>';
    const isDriving=r.mode==='drive';
    const score=r.scores.length?'<ol>'+r.scores.map(s=>'<li>'+escape(s.name)+' · '+timed(s.ms)+'</li>').join('')+'</ol>':'';
    return '<section><h3>'+escape(modes[r.mode])+' · '+r.players.length+'/6</h3>'+
      '<p>Invite code <strong style="color:var(--cyan);letter-spacing:.12em;user-select:text;-webkit-user-select:text">'+
      escape(r.code)+'</strong> · You are '+escape(r.name)+(r.host?' (host)':'')+'</p>'+
      '<p>'+r.players.map(escape).join(' · ')+'</p>'+label+
      (isDriving?'<p>'+r.gates.length+'/8 stops recorded. '+(r.host?
       'Park at each stop, open this panel and mark the position. Separate stops by at least 20 m.':'The host can mark a route and start an event.')+'</p>':
       '<p>'+escape(hint())+'</p>')+
      (r.mode==='race'?'<p>Each timer starts at the first gate. Pass all gates in order.</p>':
       r.mode==='park'?'<p>Stop within 2.5 m of each target. Face either way along the marked heading for 1.1 s.</p>':
       r.mode==='relay'?'<p>Take turns stopping within 6 m of each delivery. Anyone can start.</p>':'')+
      score+(r.host?(isDriving?
        group(button('mark','Mark here'),r.gates.length?button('undo','Undo')+button('clear','Clear'):'')+
        (r.gates.length>=2?group(button('race','Time trial'),button('park','Parking'),button('relay','Relay delivery')):''):
        group(button(r.mode,'Restart'),button('drive','Free drive'))):'')+
      '<p>Quick signals</p>'+group(...signals.map((msg,i)=>button('signal'+i,msg)))+
      group(button('leave','Leave room'))+'</section>';
  }

  function leave(notify=true) {
    version++;
    clearTimeout(timer);
    current?.abort();
    if (notify && room && token) {
      fetch(route, {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({op:'leave',code:room.code,token}), keepalive:true}).catch(()=>{});
    }
    room=token=pending=current=undefined;
    fleet=[]; busy=false; fails=0; message='';
  }

  function sync(next) {
    const prev=room;
    const summarize = r => r && JSON.stringify([r.host,r.players,r.round,r.progress,r.gates,r.scores,r.pass]);
    if (next.token) token=next.token;
    room=next;
    fleet=room.peers.map(t=>{
      const car=fleet.find(e=>e.name===t.name);
      if (!car || distance(car,t)>45) return {...t,target:t};
      car.target=t;
      return car;
    });
    const changed=summarize(prev)!==summarize(room) || fails>0 || message;
    fails=0; message='';
    if (prev && next.ping && next.ping.at!==prev.ping?.at) notice(next.ping.text);
    if (!changed) return;
    if (!prev) notice(room.name+' joined '+room.code);
    else if (room.round!==prev.round) notice(modes[room.mode]+' · '+hint());
    else if (room.mode!=='drive' && room.progress!==prev.progress) notice(hint());
    else if (room.players.length!==prev.players.length) notice(room.players.length+' in room');
    refresh();
  }

  async function send(operation) {
    const generation=version;
    if (busy) { if (operation.op!=='sync' && room) pending=operation; return; }
    busy=true;
    clearTimeout(timer);
    const controller = new AbortController();
    current=controller;
    const timeout=setTimeout(()=>controller.abort(),3800);
    try {
      const response=await fetch(route, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...operation,code:room?.code||operation.code,token,pose}),
        signal:controller.signal, credentials:'same-origin', redirect:'error'
      });
      const data=await response.json();
      if (generation!==version) return;
      if (!response.ok) {
        if (response.status>=500 || response.status===429 && room) throw Error('Temporary interruption');
        if (response.status===401 || response.status===404) leave(false);
        message=typeof data.error==='string'? data.error : 'Room unavailable. Use the City Life server.';
        notice(message); refresh(); return;
      }
      if (!Array.isArray(data.peers) || !Object.prototype.hasOwnProperty.call(modes,data.mode) || !Array.isArray(data.gates)) throw Error('Incompatible server');
      sync(data);
    } catch {
      if (generation!==version) return;
      fails++;
      if (!room || fails>8) {
        leave(false);
        message='Room service unavailable. Open the game on the included Node server. Offline play is ready.';
      } else {
        fleet=[];
        message='Reconnecting to the room…';
      }
      if (fails<=1) {notice(message); refresh();}
    } finally {
      clearTimeout(timeout);
      if (generation===version) {
        busy=false;
        current=null;
        if (room && pending && !fails) { const task=pending; pending=null; send(task); }
        else if (room) {
          pending=null;
          const delay= fails ? Math.min(5000,500*2**fails) : document.hidden?3500:
            Math.abs(pose?.speed||0)>0.2?130:350;
          timer=setTimeout(()=>send({op:'sync'}),delay);
        }
      }
    }
  }
  function click(action) {
    // An invalid invite must never start a background retry loop.
    const op=String(action).replace(/^net:/,'');
    if (op==='leave') { leave(); refresh(); return true; }
    if (op==='create' || op==='join') {
      if (room || busy) return true;
      const code=(document.getElementById('city-invite-code')?.value||'').replace(/[\s-]/g,'').toUpperCase();
      if (op==='join' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {notice('Enter an eight-character room code');return true;}
      send({op,code:op==='join'?code:undefined});
      return true;
    }
    if (room && /^signal[0-4]$/.test(op)) {send({op:'ping',choice:+op.slice(-1)});return true;}
    if (!room || !room.host) return false;
    if (Object.prototype.hasOwnProperty.call(modes,op)) send({op:'start',mode:op});
    else if (['mark','clear','undo'].includes(op)) send({op});
    else return false;
    return true;
  }
  function tick(dt,player) {
    if (player && Number.isFinite(player.x) && Number.isFinite(player.y)) {
      if(!pose) pose={};
      pose.x=player.x; pose.y=player.y;
      pose.speed=Number.isFinite(player.speed)?player.speed:0;
      pose.a=Number.isFinite(player.a)?player.a:0;
    }
    if (!room) return;
    const mix=1-Math.exp(-Math.min(Math.max(dt,0),.2)*14);
    for (const peer of fleet) {
      peer.x+=(peer.target.x-peer.x)*mix;
      peer.y+=(peer.target.y-peer.y)*mix;
      const delta=peer.target.a-peer.a;
      peer.a+=Math.atan2(Math.sin(delta),Math.cos(delta))*mix;
      peer.speed=peer.target.speed;
    }
  }
  function goal() {
    if (!room || room.mode==='drive' || room.pass || !room.gates[room.progress]) return null;
    return {...room.gates[room.progress], name:'Stop '+(room.progress+1)+'/'+room.gates.length};
  }
  function compass(angle) {
    return ['N','NE','E','SE','S','SW','W','NW'][((Math.round(angle*4/Math.PI)%8)+8)%8];
  }
  function hint() {
    if (!room) return '';
    if (fails) return message;
    if (room.mode==='drive') return room.name+' · '+room.players.length+' online';
    if (room.elapsed) return 'Team delivery · '+timed(room.elapsed);
    if (room.pass) return 'Next delivery goes to a teammate';
    const g=goal();
    if (!g) {
      const result=room.scores.find(row=>row.name===room.name);
      return result?'Finished · '+timed(result.ms):'Finished';
    }
    if (!pose) return g.name;
    const d=distance(pose,g);
    const dir=compass(Math.atan2(g.x-pose.x,g.y-pose.y));
    return g.name+' · '+Math.round(d)+' m '+dir+(room.mode==='park'?' · Park '+compass(g.a):room.mode==='relay'?' · Stop':'');
  }
  window.addEventListener('pagehide',()=>leave());
  window.CityNetwork={menu,click,tick,peers:()=>fleet,goal,hint,stop(){leave();pose=undefined;}};
})();
