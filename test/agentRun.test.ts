/* eslint-disable @n8n/community-nodes/no-restricted-imports */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INode,
} from 'n8n-workflow';

import { BrowserlessApi } from '../credentials/BrowserlessApi.credentials.ts';
import { agentRunFields } from '../nodes/Browserless/operations/agentRun/description.ts';
import { smartScrapeFields } from '../nodes/Browserless/operations/smartScrape/description.ts';
import type { AgentRunView } from '../nodes/Browserless/operations/agentRun/helpers.ts';
import { buildHttpRequestOptions } from '../nodes/Browserless/shared/transport.ts';

const require = createRequire(import.meta.url);
const typescript = require('typescript') as typeof import('typescript');
require.extensions['.ts'] = (module, filename) => {
	const source = readFileSync(filename, 'utf8');
	const compiled = typescript.transpileModule(source, {
		compilerOptions: {
			module: typescript.ModuleKind.CommonJS,
			target: typescript.ScriptTarget.ES2022,
			esModuleInterop: true,
		},
		fileName: filename,
	}).outputText;
	(module as unknown as { _compile: (code: string, fileName: string) => void })._compile(
		compiled,
		filename,
	);
};
const { Browserless } =
	require('../nodes/Browserless/Browserless.node.ts') as typeof import('../nodes/Browserless/Browserless.node.ts');

const {
	buildAgentRunBody,
	DEFAULT_TIMEOUT_MS,
	POLL_INTERVAL_MS,
	pollUntilTerminal,
	TERMINAL_RUN_STATUSES,
	waitDeadline,
	WAIT_GRACE_MS,
} =
	require('../nodes/Browserless/operations/agentRun/helpers.ts') as typeof import('../nodes/Browserless/operations/agentRun/helpers.ts');
const { parseJsonArray, parseJsonObject, splitList } =
	require('../nodes/Browserless/shared/utils.ts') as typeof import('../nodes/Browserless/shared/utils.ts');

const testNode: INode = {
	id: 'test',
	name: 'Browserless',
	type: 'browserless',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

const query = 'Open example.com and report its heading';

function view(status: string, overrides: Partial<AgentRunView> = {}): AgentRunView {
	return {
		id: 'run_test',
		status,
		data: null,
		error: null,
		steps: [],
		turns: [],
		created_at: '2026-08-20T00:00:00.000Z',
		completed_at: null,
		expires_at: null,
		...overrides,
	};
}

test('U1 builds exactly the required query', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, {}), { query });
});

test('U2 includes numeric timeout and maxSteps unchanged', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { timeout: 60000, maxSteps: 5 }), {
		query,
		timeout: 60000,
		maxSteps: 5,
	});
});

test('U3 omits undefined timeout and maxSteps', () => {
	assert.deepEqual(
		buildAgentRunBody(testNode, query, { timeout: undefined, maxSteps: undefined }),
		{
			query,
		},
	);
});

test('U4 omits empty string settings', () => {
	assert.deepEqual(
		buildAgentRunBody(testNode, query, { startUrl: '', profile: '', proxy: '', proxyCountry: '' }),
		{ query },
	);
});

test('U5 includes non-empty string settings', () => {
	assert.deepEqual(
		buildAgentRunBody(testNode, query, {
			startUrl: 'https://x.com',
			profile: 'p',
			proxy: 'residential',
			proxyCountry: 'US',
		}),
		{
			query,
			startUrl: 'https://x.com',
			profile: 'p',
			proxy: 'residential',
			proxyCountry: 'US',
		},
	);
});

test('U6 omits false boolean settings', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { stealth: false, solveCaptchas: false }), {
		query,
	});
});

test('U7 includes true boolean settings', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { stealth: true, solveCaptchas: true }), {
		query,
		stealth: true,
		solveCaptchas: true,
	});
});

test('U8 trims allowed domains and drops empty entries', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { allowedDomains: ' a.com , b.com ,, ' }), {
		query,
		allowedDomains: ['a.com', 'b.com'],
	});
});

test('U9 omits an empty allowed-domain list', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { allowedDomains: ' , ' }), { query });
});

test('U10 omits an empty response schema', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { responseSchema: '{}' }), { query });
});

test('U11 parses an object response schema', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { responseSchema: '{"type":"object"}' }), {
		query,
		responseSchema: { type: 'object' },
	});
});

for (const [name, schema] of [
	['U12 unparseable', 'not json'],
	['U13 array', '[]'],
	['U14 number', '5'],
	['supplement null', 'null'],
]) {
	test(`${name} response schema throws a clear error`, () => {
		assert.throws(
			() => buildAgentRunBody(testNode, query, { responseSchema: schema }),
			/Response Schema/,
		);
	});
}

test('U15 builds a webhook without empty events', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { webhookUrl: 'https://h/w' }), {
		query,
		webhook: { url: 'https://h/w' },
	});
});

test('U16 builds a webhook with events', () => {
	assert.deepEqual(
		buildAgentRunBody(testNode, query, { webhookUrl: 'https://h/w', webhookEvents: ['failed'] }),
		{ query, webhook: { url: 'https://h/w', events: ['failed'] } },
	);
});

test('U17 omits webhook events when there is no URL', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { webhookEvents: ['failed'] }), { query });
});

test('U18 never sends waitForResult', () => {
	assert.deepEqual(buildAgentRunBody(testNode, query, { waitForResult: true }), { query });
});

test('U19 computes the default wait deadline', () => {
	assert.equal(waitDeadline({}, 1000), 1000 + DEFAULT_TIMEOUT_MS + WAIT_GRACE_MS);
});

test('U20 computes a configured wait deadline', () => {
	assert.equal(waitDeadline({ timeout: 60000 }, 1000), 1000 + 60000 + WAIT_GRACE_MS);
});

test('U21 polls until a run succeeds', async () => {
	const statuses = ['running', 'succeeded'];
	let calls = 0;
	const result = await pollUntilTerminal({
		get: async () => view(statuses[calls++] ?? 'succeeded'),
		deadlineAt: 100,
		intervalMs: POLL_INTERVAL_MS,
		now: () => 0,
		sleep: async () => {},
	});
	assert.equal(result.waitTimedOut, false);
	assert.equal(result.view.status, 'succeeded');
	assert.equal(calls, 2);
});

test('U22 returns the last view when its deadline passes', async () => {
	const times = [0, 0, 100];
	let calls = 0;
	const result = await pollUntilTerminal({
		get: async () => {
			calls++;
			return view('running');
		},
		deadlineAt: 50,
		intervalMs: POLL_INTERVAL_MS,
		now: () => times.shift() ?? 100,
		sleep: async () => {},
	});
	assert.equal(result.waitTimedOut, true);
	assert.equal(result.view.status, 'running');
	assert.equal(calls, 3);
});

test('U23 returns a failed terminal view with its details', async () => {
	const failed = view('failed', { error: 'task failed', steps: ['opened page'] });
	const result = await pollUntilTerminal({
		get: async () => failed,
		deadlineAt: 100,
		intervalMs: POLL_INTERVAL_MS,
		now: () => 0,
		sleep: async () => {},
	});
	assert.deepEqual(result, { view: failed, waitTimedOut: false });
});

for (const status of TERMINAL_RUN_STATUSES) {
	test(`U24 treats ${status} as terminal`, async () => {
		const result = await pollUntilTerminal({
			get: async () => view(status),
			deadlineAt: 100,
			intervalMs: POLL_INTERVAL_MS,
			now: () => 0,
			sleep: async () => {},
		});
		assert.equal(result.waitTimedOut, false);
		assert.equal(result.view.status, status);
	});
}

test('U25 propagates a status request rejection', async () => {
	await assert.rejects(
		pollUntilTerminal({
			get: async () => {
				throw new Error('HTTP 503');
			},
			deadlineAt: 100,
			intervalMs: POLL_INTERVAL_MS,
			now: () => 0,
			sleep: async () => {},
		}),
		/HTTP 503/,
	);
});

test('U26 sleeps before every poll using the configured interval', async () => {
	const events: string[] = [];
	let calls = 0;
	await pollUntilTerminal({
		get: async () => {
			events.push('get');
			return view(++calls === 1 ? 'running' : 'succeeded');
		},
		deadlineAt: 100,
		intervalMs: POLL_INTERVAL_MS,
		now: () => 0,
		sleep: async (ms) => {
			events.push(`sleep:${ms}`);
		},
	});
	assert.deepEqual(events, [
		`sleep:${POLL_INTERVAL_MS}`,
		'get',
		`sleep:${POLL_INTERVAL_MS}`,
		'get',
	]);
});

test('U27 GET request options carry no body', () => {
	const options = buildHttpRequestOptions('GET', 'https://unit.invalid/run', { ignored: true });
	assert.equal(Object.hasOwn(options, 'body'), false);
	assert.equal(options.json, true);
});

test('U28 POST request options preserve their body and JSON mode', () => {
	const body = { value: 1 };
	const options = buildHttpRequestOptions('POST', 'https://unit.invalid/run', body);
	assert.equal(options.body, body);
	assert.equal(options.json, true);
});

const browserless = new Browserless();
const operationProperty = browserless.description.properties.find(
	(property) => property.name === 'operation',
)!;
const operations = (operationProperty.options ?? []) as Array<{
	name: string;
	value: string;
	description?: string;
	action?: string;
}>;

test('U29 exposes all alphabetically named operations', () => {
	assert.equal(operations.length, 22);
	const names = operations.map(({ name }) => name);
	assert.deepEqual(
		names,
		[...names].sort((a, b) => a.localeCompare(b)),
	);
	assert.ok(names.includes('Run Agent'));
});

test('U30 exposes the complete Run Agent option', () => {
	assert.deepEqual(
		operations.find(({ value }) => value === 'agentRun'),
		{
			name: 'Run Agent',
			value: 'agentRun',
			description: 'Give the browser agent a natural-language task and return its answer',
			action: 'Run a browser agent task',
		},
	);
});

test('U31 gates every Agent field and defaults waiting to true', () => {
	const queryField = agentRunFields.find(({ name }) => name === 'query');
	const waitField = agentRunFields.find(({ name }) => name === 'waitForResult');
	assert.equal(queryField?.required, true);
	assert.equal(waitField?.type, 'boolean');
	assert.equal(waitField?.default, true);
	for (const field of agentRunFields) {
		assert.deepEqual(field.displayOptions?.show?.operation, ['agentRun']);
	}
});

test('U32 exposes the agent additional settings with expected types and defaults', () => {
	const additional = agentRunFields.find(({ name }) => name === 'additionalFields');
	const settings = (additional?.options ?? []) as INodeProperties[];
	assert.deepEqual(
		settings.map(({ name, type, default: defaultValue }) => [name, type, defaultValue]),
		[
			['allowedDomains', 'string', ''],
			['formats', 'multiOptions', []],
			['maxSteps', 'number', 60],
			['onHumanNeeded', 'options', 'fail'],
			['profile', 'string', ''],
			['proxy', 'options', ''],
			['proxyCountry', 'string', ''],
			['replay', 'boolean', false],
			['responseSchema', 'json', '{}'],
			['solveCaptchas', 'boolean', false],
			['startUrl', 'string', ''],
			['stealth', 'boolean', false],
			['timeout', 'number', 900000],
			['webhookEvents', 'multiOptions', []],
			['webhookUrl', 'string', ''],
		],
	);
});

test('U33 keeps Agent Run out of shared URL and browser options', () => {
	for (const propertyName of ['url', 'options']) {
		const property = browserless.description.properties.find(({ name }) => name === propertyName);
		assert.equal(property?.displayOptions?.show?.operation?.includes('agentRun'), false);
	}
	assert.equal(operationProperty.default, 'smartScrape');
});

test('U34 injects credentials through the authenticated query parameter', () => {
	const credential = new BrowserlessApi();
	assert.equal(credential.authenticate.properties.qs.token, '={{$credentials.token}}');
});

test('U35 documents Run Agent and removes stale operation entries', () => {
	const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
	const operationsSection =
		readme.split('## Operations')[1]?.split('## Agentic browsing (MCP)')[0] ?? '';
	assert.match(operationsSection, /\*\*Run Agent\*\*/);
	for (const stale of ['Get Content', 'Scrape'])
		assert.doesNotMatch(operationsSection, new RegExp(`\\*\\*${stale}\\*\\*`));
	assert.match(readme, /Run Agent.*self-contained task over REST/);
});

test('supplement spreads Agent fields into the node description', () => {
	for (const field of agentRunFields) {
		const registered = browserless.description.properties.find(
			({ name, displayOptions }) =>
				name === field.name && displayOptions?.show?.operation?.includes('agentRun'),
		);
		assert.deepEqual(registered, field);
	}
});

test('supplement dispatches Agent Run and preserves paired-item metadata', async () => {
	let captured: IHttpRequestOptions | undefined;
	const context = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string) => {
			if (name === 'operation') return 'agentRun';
			if (name === 'query') return query;
			if (name === 'waitForResult') return false;
			if (name === 'additionalFields') return {};
			throw new Error(`Unexpected parameter: ${name}`);
		},
		getCredentials: async () => ({ url: 'https://unit.invalid', token: 'redacted' }),
		getNode: () => ({ name: 'Browserless' }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (_credential: string, options: IHttpRequestOptions) => {
				captured = options;
				return { id: 'run_unit', status: 'pending' };
			},
		},
	} as unknown as IExecuteFunctions;

	const result = await browserless.execute.call(context);
	assert.deepEqual(result, [
		[{ json: { id: 'run_unit', status: 'pending' }, pairedItem: { item: 0 } }],
	]);
	assert.equal(captured?.method, 'POST');
	assert.equal(captured?.url, 'https://unit.invalid/agent/run');
});

async function runSmartScrape(
	additionalFields: Record<string, unknown>,
): Promise<IHttpRequestOptions | undefined> {
	let captured: IHttpRequestOptions | undefined;
	const context = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _index: number, fallback: unknown) => {
			if (name === 'operation') return 'smartScrape';
			if (name === 'url') return 'https://example.com';
			if (name === 'formats' || name === 'options') return fallback;
			if (name === 'additionalFields') return additionalFields;
			throw new Error(`Unexpected parameter: ${name}`);
		},
		getCredentials: async () => ({ url: 'https://unit.invalid', token: 'redacted' }),
		getNode: () => ({ name: 'Browserless' }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (_credential: string, options: IHttpRequestOptions) => {
				captured = options;
				return { markdown: 'Page content' };
			},
		},
	} as unknown as IExecuteFunctions;

	await browserless.execute.call(context);
	return captured;
}

async function runSmartScrapeCollectingErrors(
	additionalFields: Record<string, unknown>,
): Promise<{ captured: IHttpRequestOptions | undefined; output: INodeExecutionData[][] }> {
	let captured: IHttpRequestOptions | undefined;
	const context = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _index: number, fallback: unknown) => {
			if (name === 'operation') return 'smartScrape';
			if (name === 'url') return 'https://example.com';
			if (name === 'formats' || name === 'options') return fallback;
			if (name === 'additionalFields') return additionalFields;
			throw new Error(`Unexpected parameter: ${name}`);
		},
		getCredentials: async () => ({ url: 'https://unit.invalid', token: 'redacted' }),
		getNode: () => ({ name: 'Browserless' }),
		continueOnFail: () => true,
		helpers: {
			httpRequestWithAuthentication: async (_credential: string, options: IHttpRequestOptions) => {
				captured = options;
				return { markdown: 'Page content' };
			},
		},
	} as unknown as IExecuteFunctions;

	const output = await browserless.execute.call(context);
	return { captured, output };
}

test('S1 Smart Scrape preserves existing content filter fields', () => {
	const additional = smartScrapeFields.find(({ name }) => name === 'additionalFields');
	assert.equal(additional?.type, 'collection');
	assert.deepEqual(additional?.default, {});
	assert.deepEqual(additional?.displayOptions?.show?.operation, ['smartScrape']);
	const settings = (additional?.options ?? []) as INodeProperties[];
	assert.deepEqual(
		settings
			.filter(({ name }) => ['excludeTags', 'includeTags', 'onlyMainContent'].includes(name))
			.map(({ name, type, default: defaultValue }) => [name, type, defaultValue]),
		[
			['excludeTags', 'string', ''],
			['includeTags', 'string', ''],
			['onlyMainContent', 'boolean', false],
		],
	);
	const onlyMainContent = settings.find(({ name }) => name === 'onlyMainContent');
	assert.match(onlyMainContent?.description ?? '', /^Whether /);
	assert.match(onlyMainContent?.description ?? '', /API default \(true\)/);
	assert.match(onlyMainContent?.description ?? '', /false to get the full page/);
});

test('S2 Smart Scrape preserves the request body when the option is unadded', async () => {
	const captured = await runSmartScrape({});
	assert.equal(captured?.method, 'POST');
	assert.equal(captured?.url, 'https://unit.invalid/smart-scrape');
	assert.deepEqual(captured?.body, { url: 'https://example.com', formats: ['markdown'] });
});

test('S3 Smart Scrape sends explicit false for the full page', async () => {
	const captured = await runSmartScrape({ onlyMainContent: false });
	const body = captured?.body as Record<string, unknown>;
	assert.equal(Object.hasOwn(body, 'onlyMainContent'), true);
	assert.equal(body.onlyMainContent, false);
});

test('S4 Smart Scrape sends explicit true for main content', async () => {
	const captured = await runSmartScrape({ onlyMainContent: true });
	assert.equal((captured?.body as Record<string, unknown>).onlyMainContent, true);
});

test('S5 Smart Scrape fields do not leak into shared or sibling collections', () => {
	for (const property of browserless.description.properties) {
		if (
			property.name === 'options' ||
			(property.name === 'additionalFields' &&
				!property.displayOptions?.show?.operation?.some(
					(op) => op === 'smartScrape' || op === 'batchScrape',
				))
		) {
			for (const field of ['onlyMainContent', 'includeTags', 'excludeTags']) {
				assert.equal(
					property.options?.some(({ name }) => name === field),
					false,
				);
			}
		}
	}
});

test('S6 Smart Scrape registers its additional field on the node', () => {
	const registered = browserless.description.properties.find(
		({ name, displayOptions }) =>
			name === 'additionalFields' && displayOptions?.show?.operation?.includes('smartScrape'),
	);
	assert.ok(registered);
	assert.deepEqual(
		registered,
		smartScrapeFields.find(({ name }) => name === 'additionalFields'),
	);
});

test('T1 Tag options describe their rules', () => {
	const additional = smartScrapeFields.find(({ name }) => name === 'additionalFields');
	const settings = (additional?.options ?? []) as INodeProperties[];
	for (const field of ['includeTags', 'excludeTags']) {
		const option = settings.find(({ name }) => name === field);
		assert.ok(option);
		assert.match(option.description ?? '', /CSS selectors/);
		assert.match(option.description ?? '', /up to 100/);
		assert.match(
			option.description ?? '',
			field === 'includeTags' ? /Exclude Tags/ : /Include Tags/,
		);
		assert.match(option.placeholder ?? '', /^e.g. /);
		if (field === 'includeTags') assert.match(option.description ?? '', /Only Main Content/);
	}
});

test('T2 Include Tags is trimmed and empties dropped', async () => {
	const captured = await runSmartScrape({ includeTags: ' article , main ,, .price ,' });
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		formats: ['markdown'],
		includeTags: ['article', 'main', '.price'],
	});
});

test('T3 Exclude Tags is sent', async () => {
	const captured = await runSmartScrape({ excludeTags: 'nav,footer' });
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		formats: ['markdown'],
		excludeTags: ['nav', 'footer'],
	});
});

test('T4 A list from an expression is passed through', async () => {
	const captured = await runSmartScrape({ includeTags: [' article ', '', 'h1, h2'] });
	assert.deepEqual((captured?.body as Record<string, unknown>).includeTags, ['article', 'h1, h2']);
});

test('T5 Empty lists are not sent', async () => {
	const captured = await runSmartScrape({ includeTags: ' , ', excludeTags: '' });
	assert.deepEqual(captured?.body, { url: 'https://example.com', formats: ['markdown'] });
});

test('T6 Include and Exclude is rejected before sending', async () => {
	const { captured, output } = await runSmartScrapeCollectingErrors({
		includeTags: 'article',
		excludeTags: 'nav',
	});
	assert.equal(output[0][0].json.error, 'Include Tags and Exclude Tags cannot be combined');
	assert.equal(captured, undefined);
});

test('T7 Include and Only Main Content on is rejected', async () => {
	const { captured, output } = await runSmartScrapeCollectingErrors({
		includeTags: 'article',
		onlyMainContent: true,
	});
	assert.equal(
		output[0][0].json.error,
		'Include Tags cannot be combined with Only Main Content turned on',
	);
	assert.equal(captured, undefined);
});

test('T8 Include and Only Main Content off is allowed', async () => {
	const captured = await runSmartScrape({ includeTags: 'article', onlyMainContent: false });
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		formats: ['markdown'],
		onlyMainContent: false,
		includeTags: ['article'],
	});
});

test('T9 Exclude and Only Main Content on is allowed', async () => {
	const captured = await runSmartScrape({ excludeTags: 'nav', onlyMainContent: true });
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		formats: ['markdown'],
		onlyMainContent: true,
		excludeTags: ['nav'],
	});
});

test('T10 Selector lists accept 100 entries and reject 101', async () => {
	const hundred = Array.from({ length: 100 }, (_, index) => `.c${index}`);
	for (const field of ['includeTags', 'excludeTags']) {
		const captured = await runSmartScrape({ [field]: ` , ${hundred.join(',')}, , ` });
		assert.deepEqual((captured?.body as Record<string, unknown>)[field], hundred);
	}
	for (const [field, label] of [
		['includeTags', 'Include Tags'],
		['excludeTags', 'Exclude Tags'],
	]) {
		const { captured, output } = await runSmartScrapeCollectingErrors({
			[field]: [...hundred, '.c100'].join(','),
		});
		assert.equal(output[0][0].json.error, `${label} accepts at most 100 selectors`);
		assert.equal(captured, undefined);
	}
});

test('T11 Wrong selector types are rejected', async () => {
	for (const [fields, message] of [
		[{ includeTags: 42 }, 'Include Tags must be a comma-separated list of CSS selectors'],
		[{ excludeTags: ['nav', 1] }, 'Exclude Tags must be a comma-separated list of CSS selectors'],
	] as const) {
		const { captured, output } = await runSmartScrapeCollectingErrors(fields);
		assert.equal(output[0][0].json.error, message);
		assert.equal(captured, undefined);
	}
});

test('T12 Conflicts use the tidied lists', async () => {
	const captured = await runSmartScrape({ includeTags: 'article', excludeTags: ' , ' });
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		formats: ['markdown'],
		includeTags: ['article'],
	});
});

async function runOperation(
	operation: string,
	parameters: Record<string, unknown>,
	options: {
		continueOnFail?: boolean;
		response?: unknown;
		reject?: unknown;
		typeVersion?: number;
	} = {},
): Promise<{ captured: IHttpRequestOptions | undefined; output: INodeExecutionData[][] }> {
	let captured: IHttpRequestOptions | undefined;
	const context = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _index: number, fallback: unknown) => {
			if (name === 'operation') return operation;
			if (name in parameters) return parameters[name];
			return fallback;
		},
		getCredentials: async () => ({ url: 'https://unit.invalid', token: 'redacted' }),
		getNode: () => ({
			name: 'Browserless',
			type: 'browserless',
			typeVersion: options.typeVersion ?? 1,
		}),
		continueOnFail: () => options.continueOnFail ?? false,
		helpers: {
			prepareBinaryData: async (data: Buffer, fileName: string, mimeType: string) => ({
				data: data.toString('base64'),
				fileName,
				mimeType,
			}),
			httpRequestWithAuthentication: async (_credential: string, request: IHttpRequestOptions) => {
				captured = request;
				if (options.reject) throw options.reject;
				return options.response ?? {};
			},
		},
	} as unknown as IExecuteFunctions;

	const output = await browserless.execute.call(context);
	return { captured, output };
}

test('L1 splitList trims entries, drops empties and accepts lists', () => {
	assert.deepEqual(splitList(' a, ,b ,,c'), ['a', 'b', 'c']);
	assert.deepEqual(splitList(['x ', '', ' y']), ['x', 'y']);
	assert.deepEqual(splitList(''), []);
	assert.deepEqual(splitList(undefined), []);
});

test('L2 JSON helpers parse, skip empties and reject invalid input', () => {
	assert.deepEqual(parseJsonObject(testNode, '{"a":"1"}', 'Headers'), { a: '1' });
	assert.equal(parseJsonObject(testNode, '{}', 'Headers'), undefined);
	assert.equal(parseJsonObject(testNode, '', 'Headers'), undefined);
	assert.deepEqual(parseJsonObject(testNode, { a: '1' }, 'Headers'), { a: '1' });
	assert.throws(() => parseJsonObject(testNode, '{bad', 'Headers'), /Headers must be valid JSON/);
	assert.throws(() => parseJsonObject(testNode, '[1]', 'Headers'), /Headers must be a JSON object/);
	assert.deepEqual(parseJsonArray(testNode, '[{"name":"a"}]', 'Cookies'), [{ name: 'a' }]);
	assert.equal(parseJsonArray(testNode, '[]', 'Cookies'), undefined);
	assert.throws(() => parseJsonArray(testNode, '{}', 'Cookies'), /Cookies must be a JSON array/);
});

test('M1 Crawl sends false for main content', async () => {
	const { captured } = await runOperation('crawl', {
		url: 'https://example.com',
		additionalFields: { scrapeOnlyMainContent: false },
	});
	assert.deepEqual((captured?.body as Record<string, unknown>).scrapeOptions, {
		onlyMainContent: false,
	});
});

test('M2 Crawl trims tags and paths and drops empty entries', async () => {
	const { captured } = await runOperation('crawl', {
		url: 'https://example.com',
		additionalFields: {
			scrapeIncludeTags: ' article, ,main,',
			scrapeExcludeTags: ' , ',
			includePaths: '/blog/*, ',
		},
	});
	const body = captured?.body as Record<string, unknown>;
	assert.deepEqual(body.includePaths, ['/blog/*']);
	assert.deepEqual(body.scrapeOptions, { includeTags: ['article', 'main'] });
});

test('M3 Search sends false for main content and drops empty tags', async () => {
	const { captured } = await runOperation('search', {
		query: 'browserless',
		additionalFields: {
			scrapeFormats: ['markdown'],
			scrapeOnlyMainContent: false,
			scrapeExcludeTags: 'nav, ,footer',
			scrapeIncludeTags: ',',
		},
	});
	assert.deepEqual((captured?.body as Record<string, unknown>).scrapeOptions, {
		formats: ['markdown'],
		onlyMainContent: false,
		excludeTags: ['nav', 'footer'],
	});
});

test('M4 Search and Crawl leave main content unset when the field is not added', async () => {
	const search = await runOperation('search', {
		query: 'browserless',
		additionalFields: { scrapeFormats: ['markdown'] },
	});
	assert.deepEqual((search.captured?.body as Record<string, unknown>).scrapeOptions, {
		formats: ['markdown'],
	});
	const crawl = await runOperation('crawl', { url: 'https://example.com', additionalFields: {} });
	assert.equal((crawl.captured?.body as Record<string, unknown>).scrapeOptions, undefined);
});

test('J1 Invalid JSON fails the item instead of being ignored', async () => {
	await assert.rejects(
		runOperation('exportContent', {
			url: 'https://example.com',
			additionalFields: { headers: '{not json' },
		}),
		/Headers must be valid JSON/,
	);
	const { captured, output } = await runOperation(
		'screenshot',
		{ url: 'https://example.com', options: { cookies: '[{"name": ' } },
		{ continueOnFail: true },
	);
	assert.equal(captured, undefined);
	assert.match(String(output[0][0].json.error), /Cookies must be valid JSON/);
});

test('J2 Run Function rejects invalid context JSON', async () => {
	await assert.rejects(
		runOperation('runFunction', {
			code: 'export default async () => ({})',
			context: '{oops',
		}),
		/Context must be valid JSON/,
	);
});

test('E1 Continue on fail keeps the HTTP status of API errors', async () => {
	const { output } = await runOperation(
		'search',
		{ query: 'browserless', additionalFields: {} },
		{
			continueOnFail: true,
			reject: Object.assign(new Error('Request failed with status code 401'), {
				statusCode: 401,
				httpCode: '401',
			}),
		},
	);
	const json = output[0][0].json;
	assert.equal(json.httpCode, '401');
	assert.equal(typeof json.error, 'string');
	assert.deepEqual(output[0][0].pairedItem, { item: 0 });
});

test('E2 Continue on fail keeps httpCode from an error n8n already wrapped', async () => {
	const { NodeApiError } = require('n8n-workflow') as typeof import('n8n-workflow');
	const wrapped = new NodeApiError(
		{ name: 'Browserless', type: 'browserless', typeVersion: 1 } as never,
		{ message: 'Invalid token' },
		{ httpCode: '401', description: 'Invalid token' },
	);
	const { output } = await runOperation(
		'search',
		{ query: 'browserless', additionalFields: {} },
		{ continueOnFail: true, reject: wrapped },
	);
	const json = output[0][0].json;
	assert.equal(json.httpCode, '401');
	assert.equal(json.description, 'Invalid token');
});

test('E3 An error n8n already wrapped is rethrown unchanged', async () => {
	const { NodeApiError } = require('n8n-workflow') as typeof import('n8n-workflow');
	const wrapped = new NodeApiError(
		{ name: 'Browserless', type: 'browserless', typeVersion: 1 } as never,
		{ message: 'Invalid token' },
		{ httpCode: '401' },
	);
	await assert.rejects(
		runOperation('search', { query: 'browserless', additionalFields: {} }, { reject: wrapped }),
		(error: unknown) => error === wrapped,
	);
});

test('route updates preserve agent capture, replay and handoff settings', async () => {
	const fields = {
		formats: ['html', 'screenshot'],
		replay: false,
		onHumanNeeded: 'pause',
		webhookUrl: 'https://example.com/hook',
		webhookEvents: ['needs_human'],
	};
	const { captured } = await runOperation(
		'agentRun',
		{ query, waitForResult: false, additionalFields: fields },
		{ response: { id: 'run_1', status: 'pending' } },
	);
	assert.deepEqual(captured?.body, {
		query,
		formats: fields.formats,
		replay: false,
		onHumanNeeded: 'pause',
		webhook: { url: fields.webhookUrl, events: fields.webhookEvents },
	});
	const result = await pollUntilTerminal({
		get: async () => ({ status: 'needs_human', liveURL: 'https://example.com/live' }),
		deadlineAt: 100,
		intervalMs: 1,
		now: () => 0,
		sleep: async () => {},
	});
	assert.equal(result.waitTimedOut, false);
	assert.equal(result.view.liveURL, 'https://example.com/live');
});

test('Smart Scrape sends supported body options and separate query parameters', async () => {
	const fields = {
		proxy: 'datacenter',
		profile: 'saved',
		timeout: 10000,
		emulationOs: 'ios',
		deviceType: 'tablet',
		emulatedDevice: 'ipad-pro-11',
		waitFor: 0,
		blockAds: false,
		maxAge: 0,
		strategyCache: false,
		storeInCache: false,
		headers: '{"Accept-Language":"es"}',
		location: '{"country":"US"}',
		actions: '[{"type":"click","selector":"button"}]',
		jsonOptions: '{"prompt":"Extract title"}',
		screenshotOptions: '{"fullPage":false}',
	};
	const { captured } = await runOperation('smartScrape', {
		url: 'https://example.com',
		formats: ['json', 'screenshot'],
		options: {
			cookies: '[]',
			html: '<p>ignored</p>',
			waitUntil: 'load',
			viewportWidth: 100,
			waitForTimeout: 500,
			blockAds: true,
		},
		additionalFields: fields,
	});
	assert.deepEqual(captured?.qs, {
		profile: 'saved',
		timeout: 10000,
		emulationOs: 'ios',
		deviceType: 'tablet',
		emulatedDevice: 'ipad-pro-11',
	});
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		formats: ['json', 'screenshot'],
		proxy: 'datacenter',
		waitFor: 0,
		blockAds: false,
		maxAge: 0,
		strategyCache: false,
		storeInCache: false,
		headers: { 'Accept-Language': 'es' },
		location: { country: 'US' },
		actions: [{ type: 'click', selector: 'button' }],
		jsonOptions: { prompt: 'Extract title' },
		screenshotOptions: { fullPage: false },
	});
});

test('Smart Scrape rejects malformed advanced JSON before sending', async () => {
	for (const fields of [{ actions: '{}' }, { jsonOptions: '[]' }, { headers: '{oops' }]) {
		const result = await runOperation(
			'smartScrape',
			{ url: 'https://example.com', additionalFields: fields },
			{ continueOnFail: true },
		);
		assert.equal(result.captured, undefined);
		assert.match(String(result.output[0][0].json.error), /JSON/);
	}
});

test('job operations encode IDs, preserve pagination, and keep GET bodies absent', async () => {
	for (const [operation, method, route] of [
		['agentRunGet', 'GET', '/agent/run'],
		['agentRunCancel', 'DELETE', '/agent/run'],
		['crawlGet', 'GET', '/crawl'],
		['crawlCancel', 'DELETE', '/crawl'],
		['batchScrapeGet', 'GET', '/batch-scrape'],
		['batchScrapeCancel', 'DELETE', '/batch-scrape'],
	]) {
		const response = { status: 'completed', data: [], next: 'next-page' };
		const { captured, output } = await runOperation(
			operation,
			{ jobId: 'id/?token=bad', skip: 100 },
			{ response },
		);
		assert.equal(captured?.method, method);
		assert.equal(captured?.url, `https://unit.invalid${route}/id%2F%3Ftoken%3Dbad`);
		if (method === 'GET') assert.equal(captured?.body, undefined);
		assert.deepEqual(captured?.qs, method === 'GET' && route !== '/agent/run' ? { skip: 100 } : {});
		assert.deepEqual(output, [[{ json: response, pairedItem: { item: 0 } }]]);
	}
	for (const operation of ['agentRunList', 'crawlList']) {
		const { captured } = await runOperation(operation, {
			additionalFields: { limit: 5, cursor: 'a+/=', status: 'failed', token: 'not-allowed' },
		});
		assert.deepEqual(captured?.qs, { limit: 5, cursor: 'a+/=', status: 'failed' });
		assert.equal(captured?.body, undefined);
	}
	await assert.rejects(runOperation('crawlGet', { jobId: ' ' }), /Job ID is required/);
});

test('Batch Scrape sends flat options and retains explicit false and zero', async () => {
	const { captured, output } = await runOperation(
		'batchScrape',
		{
			urls: '["https://example.com"]',
			additionalFields: {
				formats: ['rawText'],
				onlyMainContent: false,
				ignoreInvalidURLs: false,
				waitFor: 0,
				profile: 'saved',
				proxy: 'datacenter',
				headers: '{"x-test":"yes"}',
				includeTags: 'main, , article',
				webhookUrl: 'https://example.com/hook',
				webhookEvents: ['page'],
			},
		},
		{ response: { id: 'batch_1' } },
	);
	assert.equal(captured?.url, 'https://unit.invalid/batch-scrape');
	assert.deepEqual(captured?.body, {
		urls: ['https://example.com'],
		formats: ['rawText'],
		onlyMainContent: false,
		ignoreInvalidURLs: false,
		waitFor: 0,
		proxy: 'datacenter',
		headers: { 'x-test': 'yes' },
		includeTags: ['main', 'article'],
		webhook: { url: 'https://example.com/hook', events: ['page'] },
	});
	assert.deepEqual(captured?.qs, { profile: 'saved' });
	assert.deepEqual(output[0][0].json, { id: 'batch_1' });
	for (const urls of ['{}', '[]', '[1]'])
		await assert.rejects(runOperation('batchScrape', { urls }), /JSON array/);
});

test('Crawl preserves submit-only behavior and adds profile, proxy and rawText', async () => {
	const { captured, output } = await runOperation(
		'crawl',
		{
			url: 'https://example.com',
			additionalFields: { profile: 'saved', scrapeProxy: 'datacenter', formats: ['rawText'] },
		},
		{ response: { id: 'crawl_1' } },
	);
	assert.deepEqual(captured?.qs, { profile: 'saved' });
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		limit: 50,
		scrapeOptions: { proxy: 'datacenter', formats: ['rawText'] },
	});
	assert.deepEqual(output[0][0].json, { id: 'crawl_1' });
});

test('job polling stops for completion, failure, cancellation and deadline', async () => {
	for (const status of ['completed', 'failed', 'cancelled', 'in-progress']) {
		const response = { status, next: 'next-page', data: [{ url: 'https://example.com' }] };
		let reads = 0;
		const result = await pollUntilTerminal({
			get: async () => {
				reads++;
				return response;
			},
			terminalStatuses: new Set(['completed', 'failed', 'cancelled']),
			deadlineAt: 1,
			intervalMs: 1,
			now: () => 2,
			sleep: async () => {},
		});
		assert.equal(reads, 1);
		assert.deepEqual(result.view, response);
		assert.equal(result.waitTimedOut, status === 'in-progress');
	}
});

test('Search and Map forward proxy selection', async () => {
	for (const operation of ['search', 'mapUrls']) {
		const { captured } = await runOperation(operation, {
			url: 'https://example.com',
			query: 'test',
			additionalFields: { proxy: 'datacenter' },
		});
		assert.equal((captured?.body as IDataObject).proxy, 'datacenter');
	}
});

test('Scrapers list and run use authenticated routes and parse parameters', async () => {
	const listed = await runOperation('scraperList', {});
	assert.equal(listed.captured?.url, 'https://unit.invalid/scrapers');
	assert.equal(listed.captured?.method, 'GET');
	const { captured } = await runOperation('scraperRun', {
		scraper: 'test/name',
		scraperApi: 'lookup',
		additionalFields: { url: 'https://example.com', params: '{"id":123}', timeout: 12345 },
	});
	assert.equal(captured?.url, 'https://unit.invalid/scrapers/test%2Fname/lookup');
	assert.deepEqual(captured?.body, { url: 'https://example.com', params: { id: 123 } });
	assert.deepEqual(captured?.qs, { timeout: 12345 });
	await assert.rejects(
		runOperation('scraperRun', {
			scraper: 'test',
			scraperApi: 'lookup',
			additionalFields: { params: '[]' },
		}),
		/JSON object/,
	);
});

test('Unblock keeps body options and connection parameters separate', async () => {
	const { captured } = await runOperation('unblock', {
		url: 'https://example.com',
		additionalFields: {
			cookies: false,
			content: true,
			screenshot: false,
			browserWSEndpoint: true,
			ttl: 30000,
			waitForTimeout: 0,
			gotoOptions: '{"waitUntil":"load"}',
			proxy: 'residential',
			proxyCountry: 'US',
			replay: false,
			solveCaptchas: true,
			timeout: 60000,
		},
	});
	assert.equal(captured?.url, 'https://unit.invalid/chromium/unblock');
	assert.deepEqual(captured?.body, {
		url: 'https://example.com',
		cookies: false,
		content: true,
		screenshot: false,
		browserWSEndpoint: true,
		ttl: 30000,
		waitForTimeout: 0,
		gotoOptions: { waitUntil: 'load' },
	});
	assert.deepEqual(captured?.qs, {
		proxy: 'residential',
		proxyCountry: 'US',
		replay: false,
		solveCaptchas: true,
		timeout: 60000,
	});
});

test('Crawl and Batch Scrape submit then poll without losing job ID or pagination', async () => {
	await Promise.all(
		['crawl', 'batchScrape'].map(async (operation) => {
			const requests: IHttpRequestOptions[] = [];
			const params: Record<string, unknown> = {
				operation,
				url: 'https://example.com',
				urls: '["https://example.com"]',
				waitForResult: true,
				maxWait: 1000,
			};
			const response = {
				status: operation === 'crawl' ? 'completed' : 'in-progress',
				next: 'next-page',
				data: [{ url: 'https://example.com' }],
			};
			const context = {
				getInputData: () => [{ json: {} }],
				getNodeParameter: (name: string, _index: number, fallback: unknown) =>
					params[name] ?? fallback,
				getCredentials: async () => ({ url: 'https://unit.invalid' }),
				getNode: () => ({
					name: 'Browserless',
					type: 'browserless',
					typeVersion: 1,
				}),
				continueOnFail: () => false,
				helpers: {
					httpRequestWithAuthentication: async (
						_credential: string,
						request: IHttpRequestOptions,
					) => {
						requests.push(request);
						return request.method === 'POST' ? { id: 'job_1', invalidURLs: ['bad-url'] } : response;
					},
				},
			} as unknown as IExecuteFunctions;
			const output = await browserless.execute.call(context);
			const route = operation === 'crawl' ? '/crawl' : '/batch-scrape';
			assert.deepEqual(
				requests.map((r) => [r.method, r.url]),
				[
					['POST', `https://unit.invalid${route}`],
					['GET', `https://unit.invalid${route}/job_1`],
				],
			);
			assert.equal(requests[1].body, undefined);
			assert.deepEqual(output[0][0], {
				json: {
					...response,
					id: 'job_1',
					invalidURLs: ['bad-url'],
					...(operation === 'batchScrape' ? { waitTimedOut: true } : {}),
				},
				pairedItem: { item: 0 },
			});
		}),
	);
});

test('invalid wait limits fail before starting a remote job', async () => {
	for (const operation of ['crawl', 'batchScrape']) {
		const { captured, output } = await runOperation(
			operation,
			{
				url: 'https://example.com',
				urls: '["https://example.com"]',
				waitForResult: true,
				maxWait: -1,
			},
			{ continueOnFail: true },
		);
		assert.equal(captured, undefined);
		assert.match(String(output[0][0].json.error), /Max Wait/);
	}
});

test('browser REST connection options stay in the query for every supported operation', async () => {
	const connectionOptions = {
		launch: '{"headless":false,"args":["--lang=de-DE"]}',
		timeout: 60000,
		profile: 'saved',
		proxy: 'residential',
		proxyCountry: 'DE',
		proxyState: 'test_state',
		proxyCity: 'Berlin',
		proxySticky: false,
		proxyLocaleMatch: true,
		proxyPreset: 'px_test',
		externalProxyServer: 'https://proxy.example.com:443',
		verifyUpstreamCertificate: true,
		caCertificates: 'company-ca',
		token: 'must-not-override',
		emulationOs: 'ios',
	};
	const qs = {
		launch: connectionOptions.launch,
		timeout: 60000,
		profile: 'saved',
		proxy: 'residential',
		proxyCountry: 'DE',
		proxyState: 'test_state',
		proxyCity: 'Berlin',
		proxySticky: false,
		proxyLocaleMatch: true,
		proxyPreset: 'px_test',
		externalProxyServer: 'https://proxy.example.com:443',
		verifyUpstreamCertificate: true,
		caCertificates: 'company-ca',
	};
	for (const operation of [
		'screenshot',
		'pdf',
		'runFunction',
		'exportContent',
		'performanceAudit',
	]) {
		const binary = ['screenshot', 'pdf', 'exportContent'].includes(operation);
		const { captured, output } = await runOperation(
			operation,
			{
				url: 'https://example.com',
				code: 'export default async () => ({ data: "ok", type: "application/json" })',
				connectionOptions,
			},
			{
				response: binary
					? { body: Buffer.from('test'), headers: { 'content-type': 'application/zip' } }
					: { ok: true },
			},
		);
		assert.deepEqual(captured?.qs, qs);
		if (operation === 'runFunction') {
			assert.equal(typeof captured?.body, 'string');
			assert.equal(captured?.headers?.['Content-Type'], 'application/javascript');
		} else {
			assert.equal((captured?.body as IDataObject).profile, undefined);
			assert.equal((captured?.body as IDataObject).launch, undefined);
		}
		assert.deepEqual(output[0][0].pairedItem, { item: 0 });
		if (binary)
			assert.equal(output[0][0].binary?.data.data, Buffer.from('test').toString('base64'));
	}
});

test('launch options reject invalid JSON before a REST request is made', async () => {
	for (const launch of ['{bad', '[]', 'false']) {
		const { captured, output } = await runOperation(
			'runFunction',
			{ code: 'export default async () => "ok"', connectionOptions: { launch } },
			{ continueOnFail: true },
		);
		assert.equal(captured, undefined);
		assert.match(String(output[0][0].json.error), /Launch Options.*JSON/);
	}
});

test('Unblock forwards OS/device persona and launch settings without leaking into the body', async () => {
	const fields = {
		emulationOs: 'macos',
		emulatedDevice: 'macbook-air-m4',
		profile: 'saved',
		launch: { headless: false },
		proxySticky: false,
		proxyLocaleMatch: true,
	};
	const { captured } = await runOperation('unblock', {
		url: 'https://example.com',
		additionalFields: fields,
	});
	assert.deepEqual(captured?.qs, { ...fields, launch: '{"headless":false}' });
	assert.deepEqual(captured?.body, { url: 'https://example.com' });
	const mobile = await runOperation('unblock', {
		url: 'https://example.com',
		additionalFields: { emulationOs: 'ios', emulatedDevice: 'ipad-pro-11', deviceType: 'tablet' },
	});
	assert.deepEqual(mobile.captured?.qs, {
		emulationOs: 'ios',
		emulatedDevice: 'ipad-pro-11',
		deviceType: 'tablet',
	});
});

test('connection option UI is scoped to supported routes and keeps existing defaults', () => {
	const property = browserless.description.properties.find(
		({ name }) => name === 'connectionOptions',
	);
	assert.deepEqual(property?.default, {});
	assert.deepEqual(property?.displayOptions?.show?.operation, [
		'screenshot',
		'pdf',
		'runFunction',
		'exportContent',
		'performanceAudit',
	]);
	assert.equal(
		property?.options?.some(({ name }) => name === 'emulationOs'),
		false,
	);
	const unblock = browserless.description.properties.find(
		({ name, displayOptions }) =>
			name === 'additionalFields' && displayOptions?.show?.operation?.includes('unblock'),
	);
	for (const name of ['emulationOs', 'emulatedDevice', 'deviceType', 'launch', 'profile'])
		assert.ok(unblock?.options?.some((field) => field.name === name));
});

test('Screenshot consent modal blocking preserves explicit false', async () => {
	for (const blockConsentModals of [true, false]) {
		const { captured } = await runOperation(
			'screenshot',
			{ url: 'https://example.com', additionalFields: { blockConsentModals } },
			{ response: { body: Buffer.from('test'), headers: {} } },
		);
		assert.equal((captured?.body as IDataObject).blockConsentModals, blockConsentModals);
		assert.deepEqual(captured?.qs, {});
	}
});

test('Unblock excludes query parameters outside its REST contract', async () => {
	const { captured } = await runOperation('unblock', {
		url: 'https://example.com',
		additionalFields: {
			emulationOs: 'windows',
			screen: '1920x1080',
			deviceScaleFactor: 1.25,
			deviceSlot: 0,
		},
	});
	assert.deepEqual(captured?.qs, { emulationOs: 'windows' });
	const fields = browserless.description.properties.find(
		({ name, displayOptions }) =>
			name === 'additionalFields' && displayOptions?.show?.operation?.includes('unblock'),
	);
	for (const name of ['screen', 'deviceScaleFactor', 'deviceSlot'])
		assert.equal(
			fields?.options?.some((field) => field.name === name),
			false,
		);
});

const { NodeHelpers, NodeOperationError } =
	require('n8n-workflow') as typeof import('n8n-workflow');

test('resource forms preserve every v1 operation and expose each once in v2', () => {
	const description = browserless.description;
	const properties = description.properties;
	assert.deepEqual(description.version, [1, 2]);
	const resource = properties.find(({ name }) => name === 'resource')!;
	assert.equal(NodeHelpers.displayParameter({}, resource, { typeVersion: 1 }, description), false);
	assert.equal(NodeHelpers.displayParameter({}, resource, { typeVersion: 2 }, description), true);
	const grouped = properties.filter(
		(property) => property.name === 'operation' && property !== operationProperty,
	);
	assert.equal(grouped.length, 7);
	const groupedIds = grouped.flatMap((property) =>
		(property.options as typeof operations).map(({ value }) => value),
	);
	assert.deepEqual([...groupedIds].sort(), operations.map(({ value }) => value).sort());
	for (const option of operations) {
		const group = grouped.find((property) =>
			(property.options as typeof operations).some(({ value }) => value === option.value),
		)!;
		const resourceValue = group.displayOptions!.show!.resource![0] as string;
		const legacyParameters = {
			operation: option.value,
			url: 'https://example.com',
			query: 'test',
			waitForResult: false,
		};
		const modernParameters = { ...legacyParameters, resource: resourceValue };
		const visible = (parameters: typeof legacyParameters, version: number) =>
			properties.filter((property) =>
				NodeHelpers.displayParameter(parameters, property, { typeVersion: version }, description),
			);
		assert.deepEqual(
			visible(legacyParameters, 1).filter(({ name }) => name === 'operation'),
			[operationProperty],
		);
		assert.deepEqual(
			visible(modernParameters, 2).filter(({ name }) => name === 'operation'),
			[group],
		);
		assert.deepEqual(
			visible(legacyParameters, 1).filter(({ name }) => !['resource', 'operation'].includes(name)),
			visible(modernParameters, 2).filter(({ name }) => !['resource', 'operation'].includes(name)),
		);
		// Use n8n's parameter loader: saving an old node must not reset its operation.
		const loaded = NodeHelpers.getNodeParameters(
			properties,
			legacyParameters,
			true,
			false,
			{ typeVersion: 1 },
			description,
		)!;
		assert.equal(loaded.operation, option.value);
		assert.equal(loaded.resource, undefined);
		const loadedModern = NodeHelpers.getNodeParameters(
			properties,
			modernParameters,
			true,
			false,
			{ typeVersion: 2 },
			description,
		)!;
		assert.equal(loadedModern.operation, option.value);
		assert.equal(loadedModern.resource, resourceValue);
	}
});

test('validation helpers throw native errors with the actual node attached', () => {
	for (const validate of [
		() => parseJsonObject(testNode, '{bad', 'Headers'),
		() => parseJsonObject(testNode, '[]', 'Headers'),
		() => parseJsonArray(testNode, '{}', 'Cookies'),
		() => buildAgentRunBody(testNode, query, { responseSchema: '{bad' }),
		() => buildAgentRunBody(testNode, query, { responseSchema: 'null' }),
	]) {
		assert.throws(validate, (error: unknown) => {
			assert.ok(error instanceof NodeOperationError);
			assert.equal(error.node, testNode);
			return true;
		});
	}
});

test('all 22 operations make identical requests and outputs in old and new workflows', async () => {
	const parameters = {
		url: 'https://example.com',
		query: 'example',
		urls: '["https://example.com"]',
		jobId: 'job/test',
		scraper: 'example',
		scraperApi: 'details',
		code: 'export default async function () { return {}; }',
		context: '{"value":42}',
		waitForResult: false,
		additionalFields: {},
		options: {},
		connectionOptions: {},
	};
	for (const option of operations) {
		const group = browserless.description.properties.find(
			(property) =>
				property.name === 'operation' &&
				property.displayOptions?.show?.resource &&
				(property.options as typeof operations).some(({ value }) => value === option.value),
		)!;
		const resource = group.displayOptions!.show!.resource![0];
		const response = ['screenshot', 'pdf', 'exportContent'].includes(option.value)
			? { body: Buffer.from('fixture'), headers: { 'content-type': 'text/plain' } }
			: { id: 'job_test', status: 'completed', data: [] };
		const legacy = await runOperation(option.value, parameters, { response, typeVersion: 1 });
		const modern = await runOperation(
			option.value,
			{ ...parameters, resource },
			{ response, typeVersion: 2 },
		);
		assert.ok(legacy.captured, option.value);
		assert.deepEqual(modern, legacy, option.value);
	}
});

test('native validation errors identify later input items and preserve explicit indexes', async () => {
	for (const explicitIndex of [undefined, 0, 7]) {
		const existing =
			explicitIndex === undefined
				? undefined
				: new NodeOperationError(testNode, 'Existing failure', { itemIndex: explicitIndex });
		const context = {
			getInputData: () => [{ json: {} }, { json: {} }],
			getNodeParameter: (name: string, index: number, fallback: unknown) =>
				({
					operation: 'smartScrape',
					url: 'https://example.com',
					additionalFields: { headers: index === 1 && !existing ? '{bad' : '{}' },
				})[name] ?? fallback,
			getNode: () => testNode,
			getCredentials: async () => ({ url: 'https://unit.invalid' }),
			continueOnFail: () => false,
			helpers: {
				httpRequestWithAuthentication: async () => {
					if (existing) throw existing;
					return {};
				},
			},
		} as unknown as IExecuteFunctions;
		await assert.rejects(browserless.execute.call(context), (error: unknown) => {
			assert.ok(error instanceof NodeOperationError);
			assert.equal(error.context.itemIndex, explicitIndex ?? 1);
			assert.equal(error.node, testNode);
			if (existing) assert.equal(error, existing);
			return true;
		});
	}
});
