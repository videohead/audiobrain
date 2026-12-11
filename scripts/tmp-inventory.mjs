import catalog from '../contracts/operator-catalog.json' with { type: 'json' };
console.log('limits:', JSON.stringify(catalog.limits));
for (const o of catalog.operators) {
  console.log(`${o.kind} | ${o.title} | ${(o.description || '').slice(0, 100)} | in:[${(o.inputs || []).map(p => p.id + ':' + p.type).join(', ')}] | out:[${(o.outputs || []).map(p => p.id + ':' + p.type).join(', ')}] | params:[${(o.params || []).map(p => `${p.id}(${p.type}${p.default !== undefined ? '=' + p.default : ''})`).join(', ')}]`);
}