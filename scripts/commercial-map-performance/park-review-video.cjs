// Compose videos of the actual browser. Do not time opening from an encoded screencast.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const [qa, out] = process.argv.slice(2);
if (!out) throw Error('Expected capture and output directories');
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const font = process.env.PARK_FONT || '/System/Library/Fonts/Supplemental/Arial Bold.ttf';
function pair(name, left, right, title, matchPoses = false) {
  const filters = [];
  const inputs = [left, right];
  const tags = ['Base', 'Candidata'];
  const files = inputs.map((path) => qa + '/' + path);
  const parts = inputs.map((path, index) => {
    const src = '[' + index + ':v]';
    if (!matchPoses) return src;
    const poses = JSON.parse(fs.readFileSync(qa + '/' + path.split('/')[0] + '/poses.json'));
    // Match cuts between lab poses, without interpolating an invented camera path.
    const branches = poses.map((_, i) => '[v' + index + 'x' + i + ']');
    filters.push(src + 'split=' + poses.length + branches.join(''));
    const shotTags = poses.map((pose, i) => {
      const start = Math.max(0, (pose.videoMs - 350) / 1000);
      const end = i === poses.length - 1 ? pose.videoMs / 1000 + 1.8 : (poses[i + 1].videoMs - 710) / 1000;
      const tag = '[s' + index + 'x' + i + ']';
      filters.push(
        branches[i] +
          'trim=start=' +
          start +
          ':end=' +
          end +
          ',setpts=(PTS-STARTPTS)*' +
          2.3 / (end - start) +
          ',fps=25,tpad=stop_mode=clone:stop_duration=2.3,trim=duration=2.28' +
          tag,
      );
      return tag;
    });
    const tag = '[strip' + index + ']';
    for (const [view, at] of [
      ['arvoredo', 5],
      ['fachada', 3],
    ]) {
      const inputIndex = files.push(qa + '/' + path.split('/')[0].replace('video-', 'lab-') + '/' + view + '.png') - 1;
      const still = '[detail' + inputIndex + ']';
      filters.push(
        '[' + inputIndex + ':v]scale=1280:720,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1.8' + still,
      );
      shotTags.splice(at, 0, still);
    }
    filters.push(shotTags.join('') + 'concat=n=' + shotTags.length + ':v=1:a=0' + tag);
    return tag;
  });
  for (const [i, tag] of parts.entries()) {
    filters.push(
      tag +
        'scale=768:432:flags=lanczos,setsar=1,fps=25,pad=772:478:2:44:color=0x0a292d,drawtext=fontfile=' +
        font +
        ':fontcolor=white:fontsize=19:x=18:y=12:text=' +
        tags[i] +
        '    /    ' +
        title +
        (matchPoses ? '' : ',tpad=stop_mode=clone:stop_duration=3') +
        '[p' +
        i +
        ']',
    );
  }
  filters.push('[p0][p1]hstack=inputs=2:shortest=1[v]');
  execFileSync(ffmpeg, [
    '-loglevel',
    'error',
    '-y',
    ...files.flatMap((f) => ['-i', f]),
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[v]',
    '-an',
    '-vcodec',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '26',
    '-preset',
    'fast',
    '-threads',
    '3',
    '-movflags',
    '+faststart',
    out + '/' + name + '.mp4',
  ]);
}
fs.mkdirSync(out, { recursive: true });
pair('abertura', 'video-4781/entrada.webm', 'video-4784/entrada.webm', 'Abertura');
pair('consulta', 'tour-4781/consulta.webm', 'tour-4784/consulta.webm', 'Busca e movimento');
pair('p13', 'management-base/pavilhao-13.webm', 'management/pavilhao-13.webm', 'Consulta no P13');
pair('publico', 'p0/percurso-publico.webm', 'pfinal/percurso-publico.webm', 'Parque Completo');
pair('passeio', 'video-4781/passeio.webm', 'video-4784/passeio.webm', 'Percurso de luz', true);
