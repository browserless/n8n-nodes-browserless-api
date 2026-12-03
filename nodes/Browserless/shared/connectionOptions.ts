import type { INode, IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { parseJsonObject } from './utils';

export const connectionOptions: INodeProperties = {
	displayName: 'Connection Options',
	name: 'connectionOptions',
	type: 'collection',
	default: {},
	placeholder: 'Add Option',
	displayOptions: {
		show: {
			operation: ['screenshot', 'pdf', 'runFunction', 'exportContent', 'performanceAudit'],
		},
	},
	options: [
		{
			displayName: 'CA Certificates',
			name: 'caCertificates',
			type: 'string',
			default: '',
			description: 'Comma-separated names or IDs of uploaded proxy CA certificates',
		},
		{
			displayName: 'External Proxy Server',
			name: 'externalProxyServer',
			type: 'string',
			default: '',
			typeOptions: {
				password: true,
			},
			description: 'HTTP(S) proxy URL, optionally including credentials',
		},
		{
			displayName: 'Launch Options',
			name: 'launch',
			type: 'json',
			default: '{}',
			description: 'Browser launch options as JSON, such as headless, args, and defaultViewport',
		},
		{
			displayName: 'Match Proxy Locale',
			name: 'proxyLocaleMatch',
			type: 'boolean',
			default: false,
			description: 'Whether to match browser language to proxy location',
		},
		{
			displayName: 'Profile',
			name: 'profile',
			type: 'string',
			default: '',
			description: 'Saved authentication profile name',
		},
		{
			displayName: 'Proxy',
			name: 'proxy',
			type: 'options',
			default: 'residential',
			options: [
				{
					name: 'Datacenter',
					value: 'datacenter',
				},
				{
					name: 'Residential',
					value: 'residential',
				},
			],
		},
		{
			displayName: 'Proxy City',
			name: 'proxyCity',
			type: 'string',
			default: '',
			description: 'City for proxy geo-targeting',
		},
		{
			displayName: 'Proxy Country',
			name: 'proxyCountry',
			type: 'string',
			default: '',
			description: 'Two-letter proxy country code, such as US',
		},
		{
			displayName: 'Proxy Preset',
			name: 'proxyPreset',
			type: 'string',
			default: '',
			description: 'Website-specific residential proxy preset code',
		},
		{
			displayName: 'Proxy State',
			name: 'proxyState',
			type: 'string',
			default: '',
			description: 'State or province; replace spaces with underscores',
		},
		{
			displayName: 'Request Timeout',
			name: 'timeout',
			type: 'number',
			default: 30000,
			typeOptions: {
				minValue: 1,
			},
			description: 'Overall request timeout in milliseconds',
		},
		{
			displayName: 'Sticky Proxy',
			name: 'proxySticky',
			type: 'boolean',
			default: false,
			description: 'Whether to keep the same proxy IP for the session',
		},
		{
			displayName: 'Verify Proxy Certificate',
			name: 'verifyUpstreamCertificate',
			type: 'boolean',
			default: false,
			description: 'Whether to verify the upstream HTTPS proxy certificate',
		},
	],
};

export function buildConnectionQuery(node: INode, fields: IDataObject): IDataObject {
	const qs: IDataObject = {};
	for (const key of [
		'profile',
		'timeout',
		'proxy',
		'proxyCountry',
		'proxyState',
		'proxyCity',
		'proxySticky',
		'proxyLocaleMatch',
		'proxyPreset',
		'externalProxyServer',
		'verifyUpstreamCertificate',
		'caCertificates',
	]) {
		if (fields[key] !== undefined && fields[key] !== '') qs[key] = fields[key];
	}
	const launch = parseJsonObject(node, fields.launch, 'Launch Options');
	if (launch) qs.launch = JSON.stringify(launch);
	return qs;
}

export function getConnectionQuery(this: IExecuteFunctions, index: number): IDataObject {
	return buildConnectionQuery(
		this.getNode(),
		this.getNodeParameter('connectionOptions', index, {}) as IDataObject,
	);
}
