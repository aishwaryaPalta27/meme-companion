"""Build a dependency-free VSIX, using the documented VSIX manifest layout."""
import json
import pathlib
import zipfile
from xml.sax.saxutils import escape

root = pathlib.Path(__file__).resolve().parent.parent
package = json.loads((root / 'package.json').read_text())
out = root / 'dist'
out.mkdir(exist_ok=True)
target = out / ('meme-companion-' + package['version'] + '.vsix')
manifest = '''<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
 <Metadata><Identity Language="en-US" Id="{name}" Version="{version}" Publisher="{publisher}"/>
 <DisplayName>{displayName}</DisplayName><Description xml:space="preserve">{description}</Description>
 <Tags>memes,gif,codex,claude,terminal</Tags><Categories>Other</Categories>
 <Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.89.0"/>
 <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value=""/>
 <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value=""/>
 <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value=""/>
 <Property Id="Microsoft.VisualStudio.Code.ExecutesCode" Value="true"/></Properties>
 <License>extension/LICENSE</License></Metadata>
 <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation><Dependencies/>
 <Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
 <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
 <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true"/></Assets>
</PackageManifest>'''.format(**{key: escape(str(package[key])) for key in ['name', 'version', 'publisher', 'displayName', 'description']})
types = '''<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="application/json"/><Default Extension="js" ContentType="application/javascript"/><Default Extension="md" ContentType="text/markdown"/><Default Extension="vsixmanifest" ContentType="text/xml"/><Default Extension="txt" ContentType="text/plain"/></Types>'''
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as archive:
    archive.writestr('extension.vsixmanifest', manifest)
    archive.writestr('[Content_Types].xml', types)
    for entry in ['package.json', 'LICENSE', 'README.md', 'src', 'bin', 'docs']:
        p = root / entry
        files = sorted(p.rglob('*')) if p.is_dir() else [p]
        for file in files:
            if file.is_file() and file.suffix.lower() not in ('.gif', '.png', '.webp', '.apng'):
                archive.write(file, 'extension/' + file.relative_to(root).as_posix())
print(target)
