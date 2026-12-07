const $ = id => document.getElementById(id);

let tasks = JSON.parse(localStorage.getItem('ap_tasks') || '[]');
let activeTimer = null;
let remaining = 25 * 60;
let timerInterval = null;
let reminderTimers = {};

const quotes = [
  "You don't need to feel motivated. Just begin with five minutes.",
  "A little progress is still progress. Put the phone down and begin.",
  "Your future self will thank you for starting now.",
  "One task. One step. No need to be perfect.",
  "Don't trade the goal you want for the scroll you don't remember."
];

$('today').textContent = new Date().toLocaleDateString(
  undefined,
  { weekday: 'long', month: 'long', day: 'numeric' }
);

function save() {
  localStorage.setItem('ap_tasks', JSON.stringify(tasks));
  render();
}

function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('show');

  setTimeout(() => {
    $('toast').classList.remove('show');
  }, 2600);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function render() {
  const list = $('taskList');
  list.innerHTML = '';

  const sorted = [...tasks].sort(
    (a, b) => Number(a.done) - Number(b.done) ||
    (a.due || '9999').localeCompare(b.due || '9999')
  );

  if (!sorted.length) {
    list.innerHTML = `
      <div class="empty">
        <b>Your list is clear ✨</b>
        Add a task above and make a start.
      </div>`;
  }

  sorted.forEach(t => {
    const d = t.due ? new Date(t.due) : null;
    const overdue = d && !t.done && d < new Date();

    const el = document.createElement('div');
    el.className = 'task' + (t.done ? ' done' : '');

    el.innerHTML = `
      <button class="check ${t.done ? 'on' : ''}">
        ${t.done ? '✓' : ''}
      </button>

      <div class="task-main">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          ${esc(t.priority)} priority
          ${d ? ' · ' + d.toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          }) : ''}
          ${overdue ? '<span class="tag overdue">Overdue</span>' : ''}
        </div>
      </div>

      <div class="task-actions">
        <button class="icon-btn focusTask">▶</button>
        <button class="icon-btn deleteTask">✕</button>
      </div>
    `;

    el.querySelector('.check').onclick = () => {
      t.done = !t.done;

      if (t.done) {
        clearTimeout(reminderTimers[t.id]);
        toast('Nice work! One more win 🌟');
      }

      save();
    };

    el.querySelector('.deleteTask').onclick = () => {
      clearTimeout(reminderTimers[t.id]);
      tasks = tasks.filter(x => x.id !== t.id);
      save();
    };

    el.querySelector('.focusTask').onclick = () => {
      activeTimer = t.title;
      $('timerTask').textContent = 'Focusing on: ' + t.title;
      start();
    };

    list.appendChild(el);
  });

  const total = tasks.length;
  const done = tasks.filter(t => t.done).length;
  const pct = total ? Math.round(done / total * 100) : 0;

  $('taskCount').textContent = total + ' tasks';
  $('totalStat').textContent = total;
  $('doneStat').textContent = done;
  $('pendingStat').textContent = total - done;
  $('progressLabel').textContent = pct + '%';
  $('progressBar').style.width = pct + '%';

  $('progressText').textContent = total
    ? (pct === 100
      ? 'All done! Take a well-earned break.'
      : `${done} of ${total} completed. Keep going!`)
    : 'Every completed task is a win.';
}

function scheduleTask(t) {
  if (!t.due) return;

  const delay = new Date(t.due).getTime() - Date.now();

  if (delay < 0 || delay > 2147480000) return;

  clearTimeout(reminderTimers[t.id]);

  reminderTimers[t.id] = setTimeout(() => {
    const current = tasks.find(x => x.id === t.id);

    if (!current || current.done) return;

    notify('Task reminder', `It's time for: ${current.title}`);
    showModal(current.title);
  }, delay);
}

function notify(title, body) {
  if ('Notification' in window &&
      Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: 'icon.svg'
      });
    } catch (e) {}
  }
}

function showModal(title) {
  $('modalText').textContent =
    `“${title}” is waiting for you. Give it just five focused minutes.`;

  $('modal').classList.add('show');

  $('doTaskBtn').onclick = () => {
    $('modal').classList.remove('show');
    activeTimer = title;
    $('timerTask').textContent = 'Focusing on: ' + title;
    start();
  };

  $('laterBtn').onclick = () => {
    $('modal').classList.remove('show');

    setTimeout(() => {
      const t = tasks.find(x => x.title === title && !x.done);

      if (t) {
        notify('A gentle nudge', `Ready to work on ${title}?`);
        showModal(title);
      }
    }, 300000);
  };
}

$('taskForm').addEventListener('submit', e => {
  e.preventDefault();

  const title = $('taskInput').value.trim();
  if (!title) return;

  const t = {
    id: Date.now().toString(),
    title,
    due: $('taskDue').value,
    priority: $('taskPriority').value,
    done: false
  };

  tasks.push(t);

  $('taskInput').value = '';
  $('taskDue').value = '';

  save();
  scheduleTask(t);

  toast('Task added. You’ve got this! ✨');
});

$('enableNotifs').onclick = async () => {
  if (!('Notification' in window)) {
    toast('Notifications are not supported.');
    return;
  }

  const p = await Notification.requestPermission();

  toast(
    p === 'granted'
      ? 'Notifications enabled! 🔔'
      : 'Notifications were not enabled.'
  );
};

function updateClock() {
  $('clock').textContent =
    String(Math.floor(remaining / 60)).padStart(2, '0') +
    ':' +
    String(remaining % 60).padStart(2, '0');
}

function start() {
  if (timerInterval) return;

  const mins = Math.max(
    1,
    Math.min(180, Number($('minutes').value) || 25)
  );

  if (remaining === 25 * 60 || remaining <= 0) {
    remaining = mins * 60;
  }

  updateClock();
  $('startTimer').textContent = 'Ⅱ Pause';

  timerInterval = setInterval(() => {
    remaining--;
    updateClock();

    if (remaining <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;

      $('startTimer').textContent = '▶ Start';

      notify(
        'Focus session complete!',
        'Great job. Take a short break.'
      );

      toast('Focus session complete! Great work 🎉');
      remaining = 0;
      updateClock();
    }
  }, 1000);
}

$('startTimer').onclick = () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    $('startTimer').textContent = '▶ Resume';
  } else {
    start();
  }
};

$('resetTimer').onclick = () => {
  clearInterval(timerInterval);
  timerInterval = null;

  remaining = Math.max(
    1,
    Math.min(180, Number($('minutes').value) || 25)
  ) * 60;

  $('startTimer').textContent = '▶ Start';
  updateClock();
};

$('minutes').onchange = () => {
  if (!timerInterval) {
    remaining = Math.max(
      1,
      Math.min(180, Number($('minutes').value) || 25)
    ) * 60;

    updateClock();
  }
};

$('nudgeBtn').onclick = () => {
  const pending = tasks.find(t => !t.done);

  if (pending) {
    showModal(pending.title);
  } else {
    toast('Add one small task to get started 💜');
  }
};

$('quoteBtn').onclick = () => {
  $('quote').textContent =
    quotes[Math.floor(Math.random() * quotes.length)];
};

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && tasks.some(t => !t.done)) {
    toast('Welcome back. Ready for one small step? 💜');
  }
});

tasks.forEach(scheduleTask);
render();
updateClock();

if ('serviceWorker' in navigator &&
    location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
