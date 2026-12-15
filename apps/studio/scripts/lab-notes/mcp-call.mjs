/** Shared Streamable HTTP MCP client for Lab Notes production scripts. */
export function labNotesBase(defaultBase = 'http://127.0.0.1:5192') {
	return (process.env.LAB_NOTES_BASE ?? defaultBase).replace(/\/$/, '');
}

/**
 * @param {{ id?: string }} [options]
 */
export async function mcpCall(base, apiKey, name, args, options = {}) {
	const id = options.id ?? name;
	const response = await fetch(`${base}/mcp`, {
		method: 'POST',
		headers: {
			'x-api-key': apiKey,
			accept: 'application/json, text/event-stream',
			'content-type': 'application/json'
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id,
			method: 'tools/call',
			params: { name, arguments: args }
		})
	});
	if (response.status !== 200) throw new Error(`${name} HTTP ${response.status}`);
	const text = await response.text();
	const line = text.split('\n').find((l) => l.startsWith('data: '));
	if (!line) throw new Error(`${name}: empty MCP response`);
	const payload = JSON.parse(line.slice(6));
	if (payload.error) throw new Error(JSON.stringify(payload.error));
	const inner = JSON.parse(payload.result.content[0].text);
	if (payload.result.isError || inner.success === false) {
		throw new Error(inner.error ?? 'tool error');
	}
	return inner.data ?? inner;
}