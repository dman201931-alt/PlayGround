(() => {
  const recipes = {
    roll: { name: 'Butter roll', icon: '🥐', flour: 1, seconds: 8, price: 9 },
    loaf: { name: 'Honey loaf', icon: '🍞', flour: 2, seconds: 12, price: 16 },
    pie: { name: 'Moon pie', icon: '🥧', flour: 3, seconds: 17, price: 25 }
  };
  const names = ['Mara Bell', 'Elias Finch', 'June Holloway', 'Theo Moss', 'Ada Rowan', 'Caleb Pike', 'Nora Vale', 'Iris Wren', 'Otto Wells', 'Mina Fox', 'Rory Glass', 'Lena Hart', 'Silas Reed', 'Willa Gray'];
  const looks = [
    ['#d3a184','#4b3027','#48564b'], ['#b77860','#352c27','#55596a'], ['#edc39a','#6a4732','#49586a'],
    ['#aa7861','#30241f','#665347'], ['#c79773','#42322b','#4a665a'], ['#d9aa87','#49392d','#756250']
  ];
  const $ = id => document.getElementById(id);
  const moneyEl = $('money'), timerEl = $('timer'), guestNameEl = $('guestName');
  let audioContext = null;
  function beep(frequency = 580) {
    if (!state.sound) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audioContext ||= new Audio();
      if (audioContext.state === 'suspended') audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const volume = audioContext.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      volume.gain.setValueAtTime(.035, audioContext.currentTime);
      volume.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .12);
      oscillator.connect(volume); volume.connect(audioContext.destination);
      oscillator.start(); oscillator.stop(audioContext.currentTime + .12);
    } catch (_) { /* Audio is optional; the game remains fully playable without it. */ }
  }
  const state = {
    money: 28, seconds: 180, pantry: 12, stock: { roll: 1, loaf: 0, pie: 0 },
    current: null, queue: [], camera: 1, ovenLevel: 0, cameraLevel: 0,
    served: 0, escaped: 0, running: false, sound: true, toastTimer: 0,
    nextArrival: 5, clock: 0, baking: {}, gameEnded: false
  };
  const prices = { oven: [45, 80, 125], camera: [55, 85, 125] };
  const cost = key => prices[key][state[key === 'oven' ? 'ovenLevel' : 'cameraLevel']] ?? null;
  const cameraDetects = camera => camera === 2 || (camera === 1 && state.cameraLevel >= 1) || (camera === 3 && state.cameraLevel >= 2) || state.cameraLevel >= 3;

  function toast(message) {
    beep();
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function updateMoney() {
    moneyEl.textContent = `$${state.money}`;
    $('goalMeter').style.width = `${Math.max(0, Math.min(100, state.money / 120 * 100))}%`;
    $('goalText').textContent = '$120';
    $('restockButton').disabled = state.money < 8;
    updateUpgradeButtons();
  }
  function updateUpgradeButtons() {
    for (const key of ['oven','camera']) {
      const level = state[key === 'oven' ? 'ovenLevel' : 'cameraLevel'];
      const button = document.querySelector(`[data-upgrade="${key}"]`);
      const amount = cost(key);
      const name = key === 'oven' ? 'oven' : 'camera';
      $(`${name}Level`).textContent = `LV. ${level}`;
      $(`${name}Cost`).innerHTML = amount === null ? 'MAX <b>✓</b>' : `$${amount} <b>↗</b>`;
      button.disabled = amount === null || state.money < amount;
    }
  }
  function updateStock() {
    const stockItems = $('stockItems');
    const chips = Object.keys(recipes).filter(key => state.stock[key] > 0).map(key => `<span class="stock-chip">${recipes[key].icon} ${recipes[key].name} ×${state.stock[key]}</span>`);
    stockItems.innerHTML = chips.length ? chips.join('') : '<span class="empty-stock">Nothing on the shelf yet — start baking.</span>';
    $('pantryCount').textContent = state.pantry;
    document.querySelectorAll('.recipe-card').forEach(button => {
      const key = button.dataset.recipe;
      button.disabled = Boolean(state.baking[key]) || state.pantry < recipes[key].flour || !state.running;
    });
    updateCustomerPanel();
  }
  function newCustomer() {
    const recipesList = ['roll','roll','loaf','loaf','pie'];
    const order = recipesList[Math.floor(Math.random() * recipesList.length)];
    const haunted = Math.random() < 0.3;
    const twitch = haunted ? Math.random() < 0.72 : Math.random() < 0.2;
    const look = looks[Math.floor(Math.random() * looks.length)];
    return {
      name: names[Math.floor(Math.random() * names.length)], order,
      haunted, twitch, look, elapsed: 0, id: Math.random().toString(36).slice(2)
    };
  }
  function arrive() {
    const guest = newCustomer();
    if (!state.current) {
      state.current = guest;
      toast(`${guest.name} just came in.`);
    } else if (state.queue.length < 4) {
      state.queue.push(guest);
      toast(`${guest.name} joined the line (${state.queue.length} waiting).`);
    } else {
      // A busy counter should never silently stack infinite guests.
      toast('The door bell rings, but the line is full.');
    }
    updateCustomerPanel();
  }
  function nextGuest() {
    state.current = state.queue.shift() || null;
    if (state.current) state.current.elapsed = 0;
    updateCustomerPanel();
    updateCamera();
  }
  function updateCustomerPanel() {
    const guest = state.current;
    const spot = $('customerSpot');
    const serve = $('serveButton');
    const dismiss = $('dismissButton');
    if (!guest) {
      guestNameEl.textContent = state.queue.length ? 'A customer is waiting…' : 'Waiting for a customer';
      $('guestOrder').textContent = state.queue.length ? `${state.queue.length} guest${state.queue.length === 1 ? '' : 's'} in line.` : 'Bake something lovely while you wait.';
      $('guestAvatar').textContent = state.queue.length ? String(state.queue.length) : '—';
      $('guestMood').textContent = state.queue.length ? 'IN THE LINE' : 'COUNTER CLEAR';
      $('guestMood').classList.remove('alert');
      spot.innerHTML = '<div class="no-customer"><div class="door-icon">↗</div><strong>Quiet for now</strong><span>The bell above the door will ring soon.</span></div>';
      serve.disabled = true;
      dismiss.disabled = true;
      dismiss.classList.remove('ready');
      updateCamera();
      return;
    }
    guestNameEl.textContent = guest.name;
    $('guestAvatar').textContent = guest.name.split(' ').map(part => part[0]).join('');
    $('guestOrder').textContent = `Would love a ${recipes[guest.order].name.toLowerCase()} · ${recipes[guest.order].icon} ${recipes[guest.order].price} dollars`;
    const mood = $('guestMood');
    mood.textContent = guest.twitch ? 'A LITTLE NERVOUS?' : 'LOOKS OKAY';
    mood.classList.toggle('alert', guest.twitch);
    const [skin,hair,coat] = guest.look;
    spot.innerHTML = `<div class="person${guest.twitch ? ' twitch' : ''}" aria-label="Customer at counter"><span class="hair" style="--hair:${hair}"></span><span class="head" style="--skin:${skin}"></span><span class="eyes">••</span><span class="mouth"></span><span class="body" style="--coat:${coat}"></span></div>`;
    serve.disabled = !state.stock[guest.order] || !state.running;
    dismiss.disabled = !(guest.haunted && cameraDetects(state.camera));
    dismiss.classList.toggle('ready', !dismiss.disabled);
    updateCamera();
  }
  function updateCamera() {
    const cameraNames = {1:'FRONT COUNTER',2:'BACK HALL',3:'FRONT DOOR'};
    $('cameraNumber').textContent = state.camera;
    $('cameraName').textContent = cameraNames[state.camera];
    document.querySelectorAll('.cam-select').forEach(button => button.classList.toggle('active', Number(button.dataset.camera) === state.camera));
    const guest = state.current;
    const view = $('cameraView');
    const seesMonster = Boolean(guest && guest.haunted && cameraDetects(state.camera));
    $('camGuest').style.display = guest ? 'block' : 'none';
    $('camMonster').style.display = seesMonster ? 'block' : 'none';
    $('cameraEmpty').style.display = guest ? 'none' : 'grid';
    view.classList.toggle('monster-seen', seesMonster);
    $('signalLabel').textContent = seesMonster ? 'ANOMALY DETECTED' : 'SIGNAL SECURE';
    $('signalLabel').classList.toggle('warning', seesMonster);
    const dismiss = $('dismissButton');
    const canDismiss = seesMonster && state.running;
    dismiss.disabled = !canDismiss;
    dismiss.classList.toggle('ready', canDismiss);
    $('camGuest').style.left = state.camera === 3 ? '39%' : '53%';
    $('camMonster').style.left = state.camera === 3 ? '39%' : '53%';
  }
  function bake(key) {
    const recipe = recipes[key];
    if (!state.running || state.baking[key] || state.pantry < recipe.flour) return;
    state.pantry -= recipe.flour;
    const duration = Math.max(3, recipe.seconds * (1 - state.ovenLevel * .2));
    const button = document.querySelector(`[data-recipe="${key}"]`);
    state.baking[key] = true;
    button.classList.add('cooking');
    button.style.setProperty('--cook-duration', `${duration}s`);
    updateStock();
    toast(`${recipe.name} is in the oven.`);
    setTimeout(() => {
      delete state.baking[key];
      button.classList.remove('cooking');
      button.querySelector('.cook-line i').style.width = '0';
      state.stock[key]++;
      updateStock();
      toast(`${recipe.name} is ready for the shelf.`);
    }, duration * 1000);
  }
  function serve() {
    const guest = state.current;
    if (!guest || !state.stock[guest.order]) return;
    if (guest.haunted) {
      // A correct order is not proof: let the camera decide whether to trust them.
      toast('Something feels wrong. Check the security feeds first.');
      return;
    }
    state.stock[guest.order]--;
    state.money += recipes[guest.order].price;
    state.served++;
    updateMoney();
    toast(`Order served! +$${recipes[guest.order].price}`);
    nextGuest();
    updateStock();
  }
  function dismiss() {
    if (!state.current || !state.current.haunted || !cameraDetects(state.camera)) return;
    const name = state.current.name;
    state.current = null;
    state.served++;
    toast(`${name} leaves quietly. Good catch.`);
    nextGuest();
  }
  function buyFlour() {
    if (state.money < 8) return;
    state.money -= 8;
    state.pantry += 10;
    updateMoney(); updateStock();
    toast('10 scoops of flour added to the pantry.');
  }
  function buyUpgrade(key) {
    const amount = cost(key);
    if (amount === null || state.money < amount) {
      toast('Not enough in the till for that upgrade.');
      return;
    }
    state.money -= amount;
    if (key === 'oven') state.ovenLevel++;
    else state.cameraLevel++;
    updateMoney(); updateStock(); updateCustomerPanel();
    toast(key === 'oven' ? 'Quick-bake oven installed. Faster bakes from here on.' : 'Camera lenses upgraded. The counter feed can spot shadows now.');
  }
  function formatTime(total) {
    const mins = Math.floor(total / 60).toString().padStart(2,'0');
    const secs = Math.ceil(total % 60).toString().padStart(2,'0');
    return `${mins}:${secs}`;
  }
  function endGame(reason) {
    if (state.gameEnded) return;
    state.gameEnded = true;
    state.running = false;
    $('endTitle').textContent = reason === 'sunrise' ? (state.money >= 120 ? 'You made it.' : 'The night is over.') : 'The shop fell quiet.';
    $('endMessage').textContent = reason === 'sunrise'
      ? (state.money >= 120 ? 'The bakery is still warm, the till is full, and the sun is up. Nice work.' : 'You made it to sunrise. The next shift is yours to improve.')
      : 'Too many strange visitors slipped through. Lock up, take a breath, and try another night.';
    $('endMoney').textContent = `$${state.money}`;
    $('endServed').textContent = state.served;
    $('endOverlay').classList.remove('hidden');
    updateStock(); updateCamera();
  }
  function tick() {
    if (!state.running) return;
    state.seconds -= 1;
    state.clock += 1;
    timerEl.textContent = formatTime(state.seconds);
    $('cameraClock').textContent = `23:${String(Math.floor(state.clock / 60) % 60).padStart(2,'0')}:${String(state.clock % 60).padStart(2,'0')}`;
    state.nextArrival -= 1;
    if (state.nextArrival <= 0) {
      arrive();
      state.nextArrival = 11 + Math.floor(Math.random() * 7);
    }
    if (state.current) {
      state.current.elapsed++;
      const maxWait = state.current.haunted ? 32 : 46;
      if (state.current.elapsed >= maxWait) {
        if (state.current.haunted) {
          state.escaped++;
          state.money = Math.max(0, state.money - 12);
          updateMoney();
          toast('A shadow slipped away. The till loses $12.');
          if (state.escaped >= 3) { endGame('danger'); return; }
        } else {
          toast(`${state.current.name} had to get going.`);
        }
        nextGuest();
      }
    }
    if (state.seconds <= 0) { timerEl.textContent = '00:00'; endGame('sunrise'); }
  }
  function bind() {
    document.querySelectorAll('.recipe-card').forEach(button => button.addEventListener('click', () => bake(button.dataset.recipe)));
    $('serveButton').addEventListener('click', serve);
    $('dismissButton').addEventListener('click', dismiss);
    $('restockButton').addEventListener('click', buyFlour);
    document.querySelectorAll('.upgrade-row').forEach(button => button.addEventListener('click', () => buyUpgrade(button.dataset.upgrade)));
    document.querySelectorAll('.cam-select').forEach(button => button.addEventListener('click', () => { state.camera = Number(button.dataset.camera); updateCamera(); }));
    $('prevCamera').addEventListener('click', () => { state.camera = state.camera === 1 ? 3 : state.camera - 1; updateCamera(); });
    $('nextCamera').addEventListener('click', () => { state.camera = state.camera === 3 ? 1 : state.camera + 1; updateCamera(); });
    $('soundButton').addEventListener('click', event => {
      state.sound = !state.sound;
      event.currentTarget.textContent = state.sound ? '♫' : '♪̸';
      event.currentTarget.classList.toggle('muted', !state.sound);
      toast(state.sound ? 'Sound on.' : 'Sound off.');
    });
    $('restartButton').addEventListener('click', () => window.location.reload());
  }
  bind();
  updateMoney(); updateStock();
  setTimeout(() => {
    $('loadingScreen').classList.add('done');
    state.running = true;
    updateStock();
    setInterval(tick, 1000);
    toast('Welcome in. Start baking, then check the cameras.');
  }, 1900);
})();
