// Loaded only by the original menu. No career assets are fetched until the player opts in.
(() => {
 const cards=document.querySelector('#ecd-menu > .ecd-cards');
 if (document.getElementById('city-life-launch')) return;
 const play = () => location.assign('city-life/career.html');
 if (!cards) {
   // The original GitHub release uses the Cities dialog instead of the extra modes panel.
   const panel = document.getElementById('panel');
   if (!panel) return;
   const addCareer = () => {
     if (!panel.querySelector('[data-go="endless"]') || !panel.querySelector('button.route')
         || panel.querySelector('#city-life-launch')) return;
     const launch = document.createElement('button');
     launch.id = 'city-life-launch';
     launch.type = 'button';
     launch.className = 'slant';
     launch.innerHTML = '<span>City Life Career →</span>';
     launch.addEventListener('click', play);
     panel.appendChild(launch);
   };
   new MutationObserver(addCareer).observe(panel, { childList: true });
   addCareer();
   return;
 }
 const card=document.createElement('button');
 card.type='button'; card.id='city-life-launch';
 card.style.cssText='grid-column:1/-1;min-height:76px;border-color:#61dfc8;background:linear-gradient(110deg,#105357,#183950 56%,#202044)';
 card.innerHTML='<strong>City Life Career <span style="color:#79f1d8">→</span></strong><small>Drive for work, buy a home and explore the 3D city with a separate save.</small>';
 card.addEventListener('click',play);
 // Keep every existing control in its original row, including the expanded job list.
 const row=document.createElement('div');
 row.className='ecd-cards';
 row.appendChild(card);
 cards.parentElement.appendChild(row);
})();
