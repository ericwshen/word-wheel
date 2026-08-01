/* ---------------------------------------------------------------
   Word Wheel — game logic
   --------------------------------------------------------------- */

(function () {
  'use strict';

  // ---------- Puzzle ----------
  // The puzzle now arrives from the database over the network, which takes
  // time, so these can't be filled in the moment this file loads. They stay
  // empty until boot() has successfully fetched today's puzzle, and everything
  // that reads them only runs after that.
  let puzzle = null;
  let NUM_WORDS = 0; // expected to be 6

  // ---------- Tunable behavior ----------
  // How long (in milliseconds) we pause after the player fills the last empty
  // box of a word before kicking off the swipe animation. Lower = snappier but
  // can feel abrupt. Higher = more deliberate. 180 is a fast-but-readable
  // sweet spot; bump to ~250 if you want it more deliberate, drop to 0 for instant.
  const AUTO_ADVANCE_DELAY_MS = 180;

  // How long the screen-to-screen slide animation takes (auto-advance OR
  // manual swipe). 280 matches iOS-style page transitions; drop to ~200 for
  // a snappier feel, raise to ~400 for a more leisurely glide.
  const SWIPE_ANIM_MS = 280;

  // ---------- State ----------
  // phase: 'title' before Start, 'playing' during the game, 'won' after solving
  let phase = 'title';

  // Which of the 6 clue screens the player is currently on (0..NUM_WORDS-1)
  let currentScreen = 0;

  // Which letter box on the current screen is "focused" (where the next typed
  // letter will go). 0 = first box.
  let currentBox = 0;

  // The player's answers. answers[i] is an array of single-character strings
  // (lowercase), one entry per box of word i. Empty string means "not filled".
  // Built in boot(), once we know how long each word is.
  let answers = [];

  // Timer state.
  //   elapsedMs       — total milliseconds the player has spent NOT paused.
  //                     This is what we display (divided by 1000 and floored).
  //   lastTickTime    — wall-clock time of the last interval tick; we add the
  //                     delta to elapsedMs each tick unless we're paused.
  //   isTimerPaused   — true while the help overlay is open during play.
  //                     Ticks still fire but stop incrementing elapsedMs.
  let elapsedMs = 0;
  let lastTickTime = null;
  let timerInterval = null;
  let isTimerPaused = false;

  // True while a screen transition (auto-advance pause + slide animation) is
  // running. Used to block typing/swipes mid-animation so they don't fight it.
  let isAnimating = false;

  // True while the how-to-play overlay is open. Blocks input AND pauses the
  // timer so reading the rules never costs the player time.
  let isHelpOpen = false;

  // localStorage key used to remember whether this browser has seen the intro
  // before. Per-browser-per-device — see the explanation in the chat where
  // we picked this approach.
  const STORAGE_KEY_INTRO_SEEN = 'wordwheel:hasSeenIntro';

  // ---------- DOM references ----------
  const titleScreen   = document.getElementById('title-screen');
  const gameScreen    = document.getElementById('game-screen');
  const winScreen     = document.getElementById('win-screen');
  const startButton   = document.getElementById('start-button');
  const timerEl       = document.getElementById('timer');
  const dotsEl        = document.getElementById('progress-dots');
  const clueEl        = document.getElementById('clue');
  const clueNumberEl  = document.getElementById('clue-number');
  const boxesEl       = document.getElementById('boxes');
  const keyboardEl    = document.getElementById('keyboard');
  const playAreaEl    = document.getElementById('play-area');
  const finalTimeEl   = document.getElementById('final-time');
  const helpScreen    = document.getElementById('help-screen');
  const helpButton    = document.getElementById('help-button');
  const helpCloseBtn  = document.getElementById('help-close');
  const errorScreen   = document.getElementById('error-screen');
  const errorDetailEl = document.getElementById('error-detail');
  const retryButton   = document.getElementById('retry-button');

  // ---------- Startup ----------
  // boot() runs the moment the page loads. It asks the database for today's
  // puzzle and only sets the game up once that has arrived. Meanwhile the title
  // screen is already on-screen with its Start button showing "Loading…", so
  // the wait is usually invisible — the player is reading the title while the
  // request is in flight.
  //
  // `async` marks a function that does something slow (here: a network request)
  // and `await` is where it pauses until the answer comes back. The rest of the
  // page stays responsive while it waits.
  let isInitialized = false;

  async function boot() {
    try {
      puzzle = await window.loadTodaysPuzzle();
    } catch (err) {
      // Anything that went wrong — offline, server error, no puzzle for today —
      // surfaces here with a readable message from puzzle.js.
      showLoadError(err);
      return;
    }

    NUM_WORDS = puzzle.words.length;
    answers = puzzle.words.map(w => Array(w.length).fill(''));

    // Only wire up the game once, even if a retry happens to run boot() again.
    if (!isInitialized) {
      init();
      isInitialized = true;
    }

    showScreen('title');
    startButton.disabled = false;
    startButton.textContent = 'Start';
  }

  function showLoadError(err) {
    errorDetailEl.textContent = err.message;
    showScreen('error');
  }

  // The retry button is wired up outside init(), because a failed load means
  // init() never ran.
  retryButton.addEventListener('click', () => {
    errorDetailEl.textContent = '';
    showScreen('title');
    startButton.disabled = true;
    startButton.textContent = 'Loading…';
    boot();
  });

  // ---------- Initialization ----------
  function init() {
    buildDots();
    buildKeyboard();
    startButton.addEventListener('click', startGame);
    setupSwipe();
    setupHardwareKeyboard();
    setupHelp();

    // First-time players see the how-to-play automatically. We check the
    // localStorage flag — if it's missing, this is a brand-new browser/device
    // and we show the overlay on top of the title screen.
    if (!hasSeenIntro()) {
      openHelp();
    }
  }

  // Build the row of progress dots (one per clue).
  function buildDots() {
    dotsEl.innerHTML = '';
    for (let i = 0; i < NUM_WORDS; i++) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dotsEl.appendChild(dot);
    }
  }

  // Build the on-screen QWERTY keyboard.
  // Layout mirrors iOS / NYT word games: backspace lives on the bottom-right.
  function buildKeyboard() {
    const rows = [
      ['Q','W','E','R','T','Y','U','I','O','P'],
      ['A','S','D','F','G','H','J','K','L'],
      ['Z','X','C','V','B','N','M','DEL']
    ];
    keyboardEl.innerHTML = '';
    rows.forEach(row => {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      row.forEach(key => {
        const keyEl = document.createElement('button');
        keyEl.type = 'button';
        keyEl.className = 'kb-key';
        if (key === 'DEL') {
          keyEl.classList.add('wide');
          keyEl.textContent = '⌫'; // ⌫ erase-to-left symbol
          keyEl.setAttribute('aria-label', 'Backspace');
          keyEl.addEventListener('click', handleBackspace);
        } else {
          keyEl.textContent = key;
          keyEl.addEventListener('click', () => handleLetter(key));
        }
        rowEl.appendChild(keyEl);
      });
      keyboardEl.appendChild(rowEl);
    });
  }

  // ---------- Screen transitions ----------
  function showScreen(name) {
    titleScreen.classList.toggle('visible', name === 'title');
    gameScreen.classList.toggle('visible', name === 'game');
    winScreen.classList.toggle('visible', name === 'win');
    errorScreen.classList.toggle('visible', name === 'error');
  }

  function startGame() {
    phase = 'playing';
    elapsedMs = 0;
    lastTickTime = Date.now();
    isTimerPaused = false;
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(tickTimer, 250);
    updateTimerDisplay();
    currentScreen = 0;
    currentBox = 0;
    renderClueScreen();
    showScreen('game');
  }

  function win() {
    phase = 'won';
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    finalTimeEl.textContent = formatTime(Math.floor(elapsedMs / 1000));
    showScreen('win');
  }

  // ---------- Timer ----------
  // The interval fires every 250ms. Each tick we measure how much real time
  // passed since the previous tick and add it to elapsedMs — unless we're
  // paused, in which case we just advance lastTickTime so resuming doesn't
  // suddenly count the paused interval as elapsed.
  function tickTimer() {
    const now = Date.now();
    if (!isTimerPaused) {
      elapsedMs += (now - lastTickTime);
      updateTimerDisplay();
    }
    lastTickTime = now;
  }

  function pauseTimer() {
    if (!isTimerPaused) isTimerPaused = true;
  }

  function resumeTimer() {
    if (isTimerPaused) {
      lastTickTime = Date.now(); // discard time spent paused
      isTimerPaused = false;
    }
  }

  function updateTimerDisplay() {
    timerEl.textContent = formatTime(Math.floor(elapsedMs / 1000));
  }

  function formatTime(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  // ---------- How-to-play overlay ----------
  // The overlay is shown automatically the first time a browser loads the
  // game (we use a localStorage flag to remember). It's also reopenable
  // anytime via the "?" button. While it's open we pause the timer and
  // block all gameplay input.

  function setupHelp() {
    helpButton.addEventListener('click', openHelp);
    helpCloseBtn.addEventListener('click', closeHelp);
  }

  function openHelp() {
    if (isHelpOpen) return;
    isHelpOpen = true;
    helpScreen.classList.add('visible');
    helpScreen.setAttribute('aria-hidden', 'false');
    if (phase === 'playing') pauseTimer();
  }

  function closeHelp() {
    if (!isHelpOpen) return;
    isHelpOpen = false;
    helpScreen.classList.remove('visible');
    helpScreen.setAttribute('aria-hidden', 'true');
    setIntroSeen(); // remember that this browser has now seen the intro
    if (phase === 'playing') resumeTimer();
  }

  // localStorage can throw in some scenarios (private browsing, full storage,
  // certain browser configurations). The intro re-showing once in those cases
  // is a tolerable fallback, so we wrap the reads/writes in try/catch.
  function hasSeenIntro() {
    try {
      return localStorage.getItem(STORAGE_KEY_INTRO_SEEN) === '1';
    } catch (e) {
      return false;
    }
  }

  function setIntroSeen() {
    try {
      localStorage.setItem(STORAGE_KEY_INTRO_SEEN, '1');
    } catch (e) {
      // ignore — user just sees the intro again next time
    }
  }

  // ---------- Rendering ----------
  function renderClueScreen() {
    clueEl.textContent = puzzle.clues[currentScreen];
    clueNumberEl.textContent = '#' + (currentScreen + 1);
    renderBoxes();
    renderDots();
  }

  function renderBoxes() {
    boxesEl.innerHTML = '';
    const word = puzzle.words[currentScreen];
    const ans = answers[currentScreen];
    for (let i = 0; i < word.length; i++) {
      const box = document.createElement('div');
      box.className = 'box';
      // First and last box of every word are "shared" — they double as a
      // letter in the neighboring word too. We tint them faintly so the
      // player can see the wheel structure.
      if (i === 0 || i === word.length - 1) box.classList.add('shared');
      if (i === currentBox) box.classList.add('focused');
      box.textContent = ans[i];
      const idx = i;
      box.addEventListener('click', () => {
        currentBox = idx;
        renderBoxes();
      });
      boxesEl.appendChild(box);
    }
  }

  function renderDots() {
    const dots = dotsEl.querySelectorAll('.dot');
    dots.forEach((d, i) => d.classList.toggle('active', i === currentScreen));
  }

  // ---------- Input ----------
  function handleLetter(letter) {
    // Block input while a screen transition is running so a stray tap can't
    // overwrite the last letter or queue up confusingly. Also block while
    // the help overlay is open.
    if (phase !== 'playing' || isAnimating || isHelpOpen) return;
    const lower = letter.toLowerCase();
    const word = puzzle.words[currentScreen];

    // Capture whether the word was already full BEFORE this keystroke.
    // We use this to decide whether to auto-advance to the next screen.
    const wasComplete = isWordFilled(currentScreen);

    answers[currentScreen][currentBox] = lower;
    syncShared(currentScreen, currentBox);

    const isComplete = isWordFilled(currentScreen);

    // Auto-advance the cursor within the word, but stop at the last box.
    // This fires both when filling empty boxes AND when editing letters in an
    // already-complete word (e.g. fixing a typo). The "isComplete" state is
    // intentionally not part of the condition — if it were, editing inside a
    // filled word would leave the cursor stuck on whichever box you tapped.
    if (currentBox < word.length - 1) currentBox++;

    renderBoxes();

    // Win check takes priority — if all 6 are right, jump straight to the win screen.
    if (isPuzzleSolved()) {
      win();
      return;
    }

    // If THIS keystroke just completed the word (wasn't full before, is full now),
    // auto-swipe to the next clue after a brief pause so the player sees the letter
    // land before the screen changes.
    if (isComplete && !wasComplete) {
      // Lock input IMMEDIATELY (don't wait for the pause to end) so further
      // taps during the 180ms pause are ignored, not queued.
      isAnimating = true;
      setTimeout(() => {
        if (phase === 'playing') {
          animateSwipe('forward');
        } else {
          isAnimating = false;
        }
      }, AUTO_ADVANCE_DELAY_MS);
    }
  }

  function handleBackspace() {
    if (phase !== 'playing' || isAnimating || isHelpOpen) return;
    const ans = answers[currentScreen];
    if (ans[currentBox] !== '') {
      // Current box has a letter — clear it but stay put.
      ans[currentBox] = '';
      syncShared(currentScreen, currentBox);
    } else if (currentBox > 0) {
      // Current box is already empty — step back and clear that one.
      currentBox--;
      ans[currentBox] = '';
      syncShared(currentScreen, currentBox);
    }
    renderBoxes();
    // Note: deleting can't create a win, so no isPuzzleSolved() check needed here.
  }

  // Keep the two ends of a shared-letter pair in sync. The first box of word
  // N is the same letter as the last box of word N-1 (with wraparound), so
  // when either is changed we copy the value to its twin.
  function syncShared(screenIdx, boxIdx) {
    const word = puzzle.words[screenIdx];
    const value = answers[screenIdx][boxIdx];
    if (boxIdx === word.length - 1) {
      // Last box of this word = first box of next word.
      const nextIdx = (screenIdx + 1) % NUM_WORDS;
      answers[nextIdx][0] = value;
    } else if (boxIdx === 0) {
      // First box of this word = last box of previous word.
      const prevIdx = (screenIdx - 1 + NUM_WORDS) % NUM_WORDS;
      const prevWord = puzzle.words[prevIdx];
      answers[prevIdx][prevWord.length - 1] = value;
    }
  }

  // True when every box of `screenIdx`'s word has a letter in it (right or wrong).
  function isWordFilled(screenIdx) {
    return answers[screenIdx].every(c => c !== '');
  }

  // True when every word's filled letters match the puzzle exactly.
  // This is the only place we ever "judge" the player's input.
  function isPuzzleSolved() {
    for (let i = 0; i < NUM_WORDS; i++) {
      const guess = answers[i].join('').toLowerCase();
      const target = puzzle.words[i].toLowerCase();
      if (guess !== target) return false;
    }
    return true;
  }

  // ---------- Navigation between clue screens ----------
  // Both auto-advance and manual swipe go through animateSwipe(), which slides
  // the old screen off in one direction and the new screen in from the other.

  function nextScreen() {
    if (isAnimating) return;
    animateSwipe('forward');
  }

  function prevScreen() {
    if (isAnimating) return;
    animateSwipe('backward');
  }

  // Animate a swipe between clue screens.
  //   direction = 'forward'  — old slides LEFT off-screen, new comes IN from right
  //   direction = 'backward' — old slides RIGHT off-screen, new comes IN from left
  function animateSwipe(direction) {
    isAnimating = true;
    const stage = document.getElementById('play-stage');
    const playArea = document.getElementById('play-area');

    // 1. Snapshot the current screen as a visual-only clone that will slide off.
    //    cloneNode(true) copies the DOM but NOT event listeners, so taps on the
    //    clone do nothing — which is what we want.
    const leaving = playArea.cloneNode(true);
    leaving.removeAttribute('id');
    leaving.classList.add('is-leaving');
    stage.appendChild(leaving);

    // 2. Advance game state and render the new clue into the (still-visible) play-area.
    if (direction === 'forward') {
      currentScreen = (currentScreen + 1) % NUM_WORDS;
    } else {
      currentScreen = (currentScreen - 1 + NUM_WORDS) % NUM_WORDS;
    }
    currentBox = firstEmptyBox(currentScreen);
    renderClueScreen();

    // 3. Immediately move the new play-area off-screen on the incoming side
    //    (right for forward, left for backward), with transitions disabled so
    //    this jump isn't visible.
    const sign = direction === 'forward' ? 1 : -1;
    playArea.style.transition = 'none';
    playArea.style.transform = `translate3d(${100 * sign}%, 0, 0)`;

    // Force the browser to apply the above style synchronously before we change it
    // again — otherwise it will collapse the two transform sets into one and skip
    // the animation. Reading offsetWidth is the standard trick to force this.
    // eslint-disable-next-line no-unused-expressions
    playArea.offsetWidth;

    // 4. Animate: leaving slides off in the outgoing direction, new returns to 0.
    const easing = 'cubic-bezier(0.2, 0, 0, 1)';
    playArea.style.transition = `transform ${SWIPE_ANIM_MS}ms ${easing}`;
    playArea.style.transform = 'translate3d(0, 0, 0)';
    leaving.style.transition = `transform ${SWIPE_ANIM_MS}ms ${easing}`;
    leaving.style.transform = `translate3d(${-100 * sign}%, 0, 0)`;

    // 5. After the animation finishes, remove the clone, clear inline styles
    //    on the real play-area, and re-enable input.
    setTimeout(() => {
      leaving.remove();
      playArea.style.transition = '';
      playArea.style.transform = '';
      isAnimating = false;
    }, SWIPE_ANIM_MS + 30); // small buffer so the transition is definitely done
  }

  // When you land on a clue, focus the first empty box (or box 0 if full).
  function firstEmptyBox(screenIdx) {
    const ans = answers[screenIdx];
    for (let i = 0; i < ans.length; i++) {
      if (ans[i] === '') return i;
    }
    return 0;
  }

  // ---------- Touch swipe (phone) ----------
  function setupSwipe() {
    let startX = null;
    let startY = null;
    let tracking = false;
    const SWIPE_THRESHOLD = 40; // pixels of horizontal movement to count as a swipe

    // Only listen on the play area so swipes on the keyboard don't fight with key taps.
    playAreaEl.addEventListener('touchstart', (e) => {
      if (phase !== 'playing' || isAnimating || isHelpOpen) return;
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
    }, { passive: true });

    playAreaEl.addEventListener('touchend', (e) => {
      if (!tracking || phase !== 'playing' || isAnimating || isHelpOpen) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) nextScreen(); // swipe left → next
        else prevScreen();        // swipe right → previous
      }
      startX = startY = null;
    }, { passive: true });

    playAreaEl.addEventListener('touchcancel', () => {
      tracking = false;
      startX = startY = null;
    }, { passive: true });
  }

  // ---------- Hardware keyboard (for desktop testing) ----------
  function setupHardwareKeyboard() {
    document.addEventListener('keydown', (e) => {
      // Escape always closes the help overlay if it's open.
      if (isHelpOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeHelp();
        }
        return;
      }

      if (phase === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startGame();
        }
        return;
      }
      if (phase !== 'playing' || isAnimating) return;

      if (e.key === 'ArrowRight')      { e.preventDefault(); nextScreen(); }
      else if (e.key === 'ArrowLeft')  { e.preventDefault(); prevScreen(); }
      else if (e.key === 'Backspace')  { e.preventDefault(); handleBackspace(); }
      else if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); handleLetter(e.key.toUpperCase()); }
    });
  }

  // ---------- Go ----------
  // Fetch today's puzzle, then set the game up.
  boot();
})();
