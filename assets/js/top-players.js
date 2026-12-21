// emojo's top 5 players, read live from Firestore on every visit.
// Firestore rules let signed-out visitors list at most 5 scores, so this asks for exactly 5.
// On any error, or with nobody on the board yet, the section stays hidden.
(function () {
  var section = document.getElementById('top-players');
  if (!section || !window.fetch) return;

  var PROJECT = section.getAttribute('data-project');
  var KEY = section.getAttribute('data-key');
  var SMILE = section.getAttribute('data-smile');
  var TWEMOJI = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/';
  var LIMIT = 5;

  // The apps' mascot colors (iOS MascotAvatar.colors), picked the same way from the uid.
  var COLORS = ['#2DB9DD', '#5856D6', '#FF2D55', '#FF9500', '#34C759', '#AF52DE', '#FFCC00'];
  var MASK = (1n << 64n) - 1n;

  // FNV-1a seed and one splitmix64 step, like the apps' SeededGenerator.
  function colorFor(uid) {
    var hash = 0xcbf29ce484222325n;
    var bytes = new TextEncoder().encode(uid);
    for (var i = 0; i < bytes.length; i++) {
      hash ^= BigInt(bytes[i]);
      hash = (hash * 0x100000001b3n) & MASK;
    }
    var z = (hash + 0x9e3779b97f4a7c15n) & MASK;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    z = z ^ (z >> 31n);
    return COLORS[Number(z % BigInt(COLORS.length))];
  }

  function twemoji(codepoints, alt, className) {
    var img = document.createElement('img');
    img.src = TWEMOJI + codepoints + '.svg';
    img.alt = alt;
    img.className = className;
    img.width = 24;
    img.height = 24;
    return img;
  }

  function flag(code) {
    if (!/^[A-Z]{2}$/.test(code || '')) return null;
    var points = code.split('').map(function (c) { return (0x1f1e6 + c.charCodeAt(0) - 65).toString(16); });
    var name = code;
    try { name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch (e) {}
    var img = twemoji(points.join('-'), name, 'tp-flag');
    img.title = name;
    return img;
  }

  // Standard competition ranking, like the apps: 1, 2, 2, 4.
  function ranked(rows) {
    return rows.map(function (row, i) {
      row.rank = i > 0 && rows[i - 1].solved === row.solved ? rows[i - 1].rank : i + 1;
      return row;
    });
  }

  function render(rows) {
    var list = section.querySelector('ol');
    rows.forEach(function (row) {
      var li = document.createElement('li');

      var rank = document.createElement('span');
      rank.className = 'tp-rank';
      var medal = { 1: ['1f947', '1st'], 2: ['1f948', '2nd'], 3: ['1f949', '3rd'] }[row.rank];
      if (medal) rank.appendChild(twemoji(medal[0], medal[1], 'tp-medal'));
      else rank.textContent = row.rank;

      var avatar = document.createElement('span');
      avatar.className = 'tp-avatar';
      avatar.style.backgroundColor = colorFor(row.uid);
      var smile = document.createElement('img');
      smile.src = SMILE;
      smile.alt = '';
      avatar.appendChild(smile);

      var name = document.createElement('span');
      name.className = 'tp-name';
      name.textContent = '@' + row.username;
      var flagImg = flag(row.country);
      if (flagImg) name.appendChild(flagImg);

      var solved = document.createElement('span');
      solved.className = 'tp-solved';
      solved.textContent = row.solved + ' solved';

      li.append(rank, avatar, name, solved);
      list.appendChild(li);
    });
    section.hidden = false;
  }

  fetch('https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents:runQuery?key=' + KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'scores' }],
        orderBy: [
          { field: { fieldPath: 'solved' }, direction: 'DESCENDING' },
          { field: { fieldPath: 'updatedAt' }, direction: 'ASCENDING' }
        ],
        limit: LIMIT
      }
    })
  })
    .then(function (response) { return response.ok ? response.json() : []; })
    .then(function (results) {
      var rows = results.filter(function (r) { return r.document; }).map(function (r) {
        var f = r.document.fields || {};
        return {
          uid: r.document.name.split('/').pop(),
          username: f.username && f.username.stringValue,
          solved: Number(f.solved && f.solved.integerValue),
          country: f.country && f.country.stringValue
        };
      }).filter(function (row) { return row.username && !isNaN(row.solved); });
      if (rows.length) render(ranked(rows));
    })
    .catch(function () {});
})();
