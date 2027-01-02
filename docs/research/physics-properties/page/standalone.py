# The page as one file (pictures, sounds and scripts inside it), for sending: page/standalone.html, not kept in git.
import base64, glob, json, os, re
D = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(D, f)).read()
b64 = lambda f: base64.b64encode(open(os.path.join(D, f), 'rb').read()).decode()
s = rd('index.html')
s = re.sub(r'src="(img/[^"]+)"', lambda m: f'src="data:image/jpeg;base64,{b64(m[1])}"', s)
snd = {os.path.basename(f)[:-4]: 'data:audio/mpeg;base64,' + b64('snd/' + os.path.basename(f)) for f in glob.glob(D + '/snd/*.mp3')}
s = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>' + rd(m[1]).replace('</script', '<\\/script') + '</script>', s)
s = s.replace('new Audio(`snd/${n}.mp3`)', 'new Audio(SND[n])').replace('</main>', '</main><script>window.SND=' + json.dumps(snd) + '</script>')
# (the reports are beside the page, not in this file)
s = re.sub(r'<a href="\.\./[^"]+">([^<]+)</a>', r'\1', s)
open(D + '/standalone.html', 'w').write(s)
print(len(s) // 1024, 'KB')
