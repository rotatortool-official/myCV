/* Videos: every .film shows a cover that links to YouTube. A click swaps the
   cover for the player, so nothing loads from YouTube before that. Starting one
   video stops the other. Without this script the covers are plain links.
   revolver.js uses film.play and film.stop too. */
const film = (() => {
  const all = [...document.querySelectorAll('.film')];
  const plain = e => !(e.ctrlKey || e.metaKey || e.shiftKey);
  function stop(box) {
    const f = box.querySelector('iframe');
    if (f) { f.remove(); box.querySelector('a').hidden = false; }
  }
  function play(box, quiet) {
    all.forEach(stop);
    const cover = box.querySelector('a'), f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + cover.pathname.slice(1) + '?autoplay=1&rel=0&playsinline=1' + (quiet ? '&mute=1' : '');
    f.title = box.dataset.title; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    cover.hidden = true; box.append(f); f.focus({ preventScroll: true });
  }
  all.forEach(box => box.querySelector('a').addEventListener('click', e => { if (plain(e)) { e.preventDefault(); play(box); } }));
  return { play, stop, plain };
})();
