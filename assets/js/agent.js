/* A model-based utility agent with an explicit, finite action space. */
(() => {
  const states = [0, 60, 100, 140];
  const names = ['Offline','Eco','Normal','Boost'];
  const power = [0, 0.55, 0.85, 1.35];
  const profile = [42,36,32,30,32,43,55,74,86,89,81,78,83,84,80,83,88,94,99,97,91,80,67,53];
  function observe(h, cfg) {
    const active = h >= 17 && h < 21;
    const demand = [0.72,1,0.85].map(k => Math.round(k * profile[h] * cfg.load / 100));
    const scale = [1,1,1];
    let price = cfg.price / 100;
    if (active) {
      if (cfg.event === 'crowd') demand[1] += 80;
      if (cfg.event === 'surge') demand.forEach((v,i) => demand[i] = Math.round(v * 1.45));
      if (cfg.event === 'outage') scale[1] = 0;
      if (cfg.event === 'loss') scale[1] = 0.55;
      if (cfg.event === 'price') price *= 4;
    }
    return { demand, scale, price };
  }
  function evaluate(obs, modes, prev, penalty) {
    const cap = modes.map((m,i) => states[m] * obs.scale[i]);
    const residual = obs.demand.map((d,i) => Math.max(0,d-cap[i]));
    const spare = cap.map((c,i) => Math.max(0,c-obs.demand[i]));
    // Only adjacent cells overlap. Forward up to 40% of each origin's load.
    const sent = [0,0,0];
    for (const [i,j] of [[0,1],[2,1],[1,0],[1,2]]) {
      const flow = Math.min(residual[i],spare[j],0.4*obs.demand[i]-sent[i]);
      sent[i] += flow;
      residual[i] -= flow;
      spare[j] -= flow;
    }
    const sum = a => a.reduce((x,y) => x+y,0);
    const requested = sum(obs.demand), unmet = sum(residual);
    const energy = sum(modes.map(m => power[m]));
    const cost = energy * obs.price;
    const changes = modes.filter((m,i) => m !== prev[i] && m && prev[i]).length;
    const score = cost + penalty * unmet + 0.04 * changes;
    return {modes, requested, unmet, energy, cost, score, changes, moved:sum(sent),
      served:requested-unmet, violation:unmet > 0.05*requested + 1e-8};
  }
  function run(cfg, policy) {
    let prev = [2,2,2];
    return profile.map((_,h) => {
      const obs = observe(h,cfg);
      const choices = obs.scale.map((s,i) => {
        if (!s) return [0];
        if (policy === 0) return [2];
        if (policy === 1) return [obs.demand[i]/s > 90 ? 3 : obs.demand[i]/s < 50 ? 1 : 2];
        return [1,2,3];
      });
      let best;
      for (const a of choices[0]) for (const b of choices[1]) for (const c of choices[2]) {
        const candidate = evaluate(obs,[a,b,c],prev,cfg.penalty);
        if (!best || candidate.score < best.score - 1e-9) best = candidate;
      }
      prev = best.modes;
      return {...best,...obs};
    });
  }
  if (typeof document === 'undefined') { module.exports = {run,observe,evaluate}; return; }
  const get = id => document.getElementById(id);
  const form = get('controls');
  if (!form) return;
  const labels = ['Static','Threshold rules','Utility agent'];
  const colours = ['#566679','#a35719','#006b64'];
  const format = (n,d=1) => n.toFixed(d);
  const hour = h => String(h).padStart(2,'0')+':00';
  let runs;
  function inspect() {
    const h = Number(get('hour').value);
    const row = runs[2][h], base = runs[0][h];
    get('clock').textContent = hour(h);
    get('hourly').textContent = 'Demand '+row.requested+' Mbps. '+runs.map((rows,i) =>
      labels[i]+' '+format(rows[h].served)+' Mbps').join(' · ');
    get('cursor').setAttribute('x1',50+h*622/23);
    get('cursor').setAttribute('x2',50+h*622/23);
    get('modes').innerHTML = row.modes.map((m,i) =>
      '<div>Site '+ 'ABC'[i]+'<strong>'+names[m]+'</strong>'+row.demand[i]+' Mbps requested</div>').join('');
    const alt = base.cost + base.unmet*Number(get('penalty').value) +
      0.04*base.modes.filter((m,i) => m && (h ? runs[2][h-1].modes[i] : 2) && m !== (h ? runs[2][h-1].modes[i] : 2)).length;
    get('reason').textContent = 'At '+hour(h)+', the agent serves '+format(row.served)+' of '+row.requested+
      ' Mbps, including '+format(row.moved)+' Mbps carried by neighbouring sites. Electricity costs £'+format(row.cost,2)+
      '. With the selected penalty, this configuration scores '+format(row.score,3)+' versus '+format(alt,3)+
      ' for normal power from the same starting state. Lower scores are better.';
  }
  function render() {
    const cfg = {event:get('event').value,load:+get('load').value,price:+get('price').value,penalty:+get('penalty').value};
    get('loadValue').textContent = cfg.load+'%';
    get('priceValue').textContent = cfg.price+'p/kWh';
    runs = labels.map((_,i) => run(cfg,i));
    get('results').innerHTML = runs.map((rows,i) => {
      const sum = k => rows.reduce((t,r) => t+Number(r[k]),0);
      return '<tr><th scope="row">'+labels[i]+'</th><td>'+format(sum('served')/24)+'</td><td>'+
        format(100*sum('served')/sum('requested'),2)+'%</td><td>'+format(sum('energy'))+'</td><td>£'+
        format(Math.round((sum('cost')+1e-9)*100)/100,2)+'</td><td>'+sum('violation')+'</td></tr>';
    }).join('');
    const max = 100*Math.ceil(Math.max(...runs[0].map(r=>r.requested))/100);
    const x = h => 50+h*622/23;
    const y = v => 214-v*184/max;
    let svg = '<rect x="'+x(16.5)+'" y="30" width="'+(x(20.5)-x(16.5))+'" height="184" fill="#edf2ef"/>';
    for(let n=0;n<=4;n++){
      const v=n*max/4;
      svg += '<path stroke="#dae4e2" d="M50 '+y(v)+'H672"/><text x="42" y="'+(y(v)+5)+'" text-anchor="end">'+v+'</text>';
    }
    for(const h of [0,4,8,12,16,20,23]) svg+='<text text-anchor="middle" x="'+x(h)+'" y="237">'+hour(h)+'</text>';
    const lines = [runs[0].map(r=>r.requested),...runs.map(rows=>rows.map(r=>r.served))];
    lines.forEach((values,i) => {
      svg += '<polyline fill="none" stroke="'+(['#829795',...colours][i])+'" stroke-width="'+[7,5,4,2.8][i]+
        '" stroke-dasharray="'+['2 5','none','8 4','none'][i]+'" points="'+values.map((v,h)=>x(h)+','+y(v)).join(' ')+'"/>';
    });
    get('graph').innerHTML=svg+'<line id="cursor" y1="21" y2="214" stroke="#152e35" stroke-dasharray="3 3"/>';
    inspect();
  }
  form.addEventListener('input',render);
  get('hour').addEventListener('input',inspect);
  get('reset').onclick = () => {form.reset(); get('hour').value=18; render();};
  render();
})();
