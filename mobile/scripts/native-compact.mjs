import ts from 'typescript'

// Share repeated string expressions in the minified offline ES module. The
// source literals stay intact, including escapes. No runtime decoder or eval.
export function poolStrings(source) {
  const file=ts.createSourceFile('app.js',source,ts.ScriptTarget.ESNext,false,ts.ScriptKind.JS)
  if(file.parseDiagnostics.length)throw Error('Invalid input to native string packing')
  const names=new Set(), counts=new Map(), uses=[]
  function visit(node,parent) {
    if(ts.isIdentifier(node))names.add(node.text)
    // Only replace expressions. Keep keys, directives and module specifiers literal.
    // Standalone templates often contain whole rows of identical markup.
    // Tagged templates need the actual template object, including raw escapes.
    if((ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)&&!ts.isTaggedTemplateExpression(parent))&&
      node.text.length>=4&&parent.name!==node&&
      !ts.isExpressionStatement(parent)&&!ts.isImportDeclaration(parent)&&!ts.isExportDeclaration(parent)&&
      !ts.isImportSpecifier(parent)&&!ts.isExportSpecifier(parent)&&
      !(ts.isCallExpression(parent)&&parent.expression.kind===ts.SyntaxKind.ImportKeyword)){
      const start=node.getStart(file),end=node.end
      const literal=source.slice(start,end)
      counts.set(literal,(counts.get(literal)||0)+1)
      uses.push({start,end,literal})
    }
    ts.forEachChild(node,child=>visit(child,node))
  }
  visit(file)
  const letters='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$_', digits=letters+'0123456789'
  let index=0
  function identifier(){
    let name
    do{
      let i=index++
      name=letters[i%letters.length]
      for(i=Math.floor(i/letters.length);i>0;i=Math.floor(i/digits.length))name+=digits[i%digits.length]
    }while(names.has(name)||name.length<2||ts.stringToToken(name)!==undefined)
    return name
  }
  const aliases=new Map()
  for(const [literal,count] of [...counts].sort((a,b)=>b[1]-a[1])){
    if(count<2)break
    const name=identifier()
    if(count*(literal.length-name.length)>literal.length+name.length+2)aliases.set(literal,name)
  }
  if(!aliases.size)return source
  const chunks=['const ',[...aliases].map(([text,name])=>name+'='+text).join(','),';\n']
  let from=0
  for(const {start,end,literal} of uses){
    const name=aliases.get(literal)
    if(!name)continue
    chunks.push(source.slice(from,start))
    if(/[\w$]/.test(source[start-1]))chunks.push(' ')
    chunks.push(name)
    if(/[\w$]/.test(source[end]))chunks.push(' ')
    from=end
  }
  return chunks.join('')+source.slice(from)
}

// The palette lives on :root. Keep the public token names for JS and other
// sheets. Use short local references only for tokens with one root definition.
export function compactPalette(css){
  const tokens=['line','ice','lime','copy','white','inset','control-radius','card','panel-radius','surface']
  const root=css.match(/:root\s*\{([^}]*)\}/)
  if(!root)return css
  const aliases=[]
  for(const [i,token] of tokens.entries()){
    const key='--premium-'+token,alias='--q'+i
    const declaration=new RegExp(key+'\\s*:','g')
    if(css.includes(alias)||!root[1].match(declaration)||css.match(declaration)?.length!==1)continue
    css=css.replaceAll('var('+key+')','var('+alias+')')
    aliases.push(alias+':var('+key+');')
  }
  return css.replace(/:root\s*\{/,opening=>opening+aliases.join(''))
}
