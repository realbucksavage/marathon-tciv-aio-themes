$exe=(Get-ChildItem 'C:\Program Files (x86)\ANTESPORTS 28R' -Recurse -Filter 'ANTESPORTS 28R.exe')[0];$base=$exe.DirectoryName;$a=[Reflection.Assembly]::LoadFrom($exe.FullName);$a.FullName;
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName WindowsBase
$bf=New-Object System.Runtime.Serialization.Formatters.Binary.BinaryFormatter
function ReadFactoryTheme($n){
$s=[IO.File]::OpenRead("$base\restore\320320\$n.turtheme")
try{$bf.Deserialize($s)}finally{$s.Dispose()}
}

$ErrorActionPreference='Stop'
$fonts=New-Object Drawing.Text.PrivateFontCollection
$fonts.AddFontFile("$pwd\ChakraPetch.ttf")
$family=$fonts.Families[0]
if($family.Name -ne "Chakra Petch"){throw "Wrong font"}
$layouts=Get-Content archive.json -Raw | ConvertFrom-Json
foreach($n in $layouts.PSObject.Properties.Name){
$layout=$layouts.$n
$o=ReadFactoryTheme 1
$d=ReadFactoryTheme 18
$r=ReadFactoryTheme 5
$anim=$o.GraphList[0]
$items=@($o.GraphList[5],$o.GraphList[6],$o.GraphList[3],$o.GraphList[4],$r.GraphList[4],$d.GraphList[4],$d.GraphList[3],$d.GraphList[5])
$o.GraphList.Clear()
$o.GraphList.Add($anim)
$o.name=[string]$n
$o.themePath="$base\theme\320320\$n.turtheme"
$o.videoName="TC$n.mp4"
$o.videoPath="$base\video\320320\TC$n.mp4"
$o.o_videoPath=$o.videoPath
$o.videoTargetPath="/mnt/SDCARD/video/$n.mp4"
$anim.FilePath=$o.videoPath
$bg=[Drawing.Bitmap]::FromFile("$pwd\TC$n.png")
$anim.bitmap=$bg.Clone()
$anim.O_bitmap=$bg.Clone()
$anim.S_bitmap=$bg.Clone()
$o.themePic=$bg.Clone()
$overlay=[Drawing.Bitmap]::new(320,320)
$g=[Drawing.Graphics]::FromImage($overlay)
$g.TextRenderingHint='AntiAliasGridFit'
$fmt=New-Object Drawing.StringFormat
$fmt.Alignment='Center'
for($i=0;$i -lt 8;$i++){
$item=$items[$i]
$item.posX=$layout[@(0,1,3,4,2,5,6,7)[$i]][0]
$item.posY=$layout[@(0,1,3,4,2,5,6,7)[$i]][1]

$c=$item.fontConfig
$c.name=$family.Name
$c.isBold=$false
$c.color=[Drawing.Color]::White
$c.size=$layout[@(0,1,3,4,2,5,6,7)[$i]][2]
$c.alignment=$d.GraphList[5].fontConfig.alignment
$item.m_data.ShowUnit=$true
$o.GraphList.Add($item)
$f=[Drawing.Font]::new($family,[single]$c.size,[Drawing.FontStyle]::Regular)
$g.DrawString(@(('52'+[char]176),('64'+[char]176),'32%','98%','47%','13','12','18:42')[$i],$f,[Drawing.Brushes]::White,$item.posX,$item.posY,$fmt)
$f.Dispose()
}
$g.Dispose()
$overlay.Save("$pwd\overlay$n.png",[Drawing.Imaging.ImageFormat]::Png)
$canvas=[Drawing.Graphics]::FromImage($o.themePic)
$canvas.DrawImageUnscaled($overlay,0,0)
$canvas.Dispose()
$o.themePic.Save("$pwd\Preview$n.png",[Drawing.Imaging.ImageFormat]::Png)
$s=[IO.File]::Create("$pwd\$n.turtheme")
try{$bf.Serialize($s,$o)}finally{$s.Dispose()}
$s=[IO.File]::OpenRead("$pwd\$n.turtheme")
try{$check=$bf.Deserialize($s)}finally{$s.Dispose()}
$check.GraphList|ForEach-Object {"$($_.TypeName) $($_.m_data.DataName) $($_.m_data.SubName) $($_.posX) $($_.fontConfig.size) $($_.fontConfig.alignment.index)"}

}
