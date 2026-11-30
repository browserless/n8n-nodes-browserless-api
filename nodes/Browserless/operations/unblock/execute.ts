import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { browserlessApiRequest } from '../../shared/transport';
import { parseJsonObject } from '../../shared/utils';
import { buildConnectionQuery } from '../../shared/connectionOptions';

export async function execute(
	this: IExecuteFunctions,
	index: number,
): Promise<INodeExecutionData[]> {
	const body: IDataObject = { url: this.getNodeParameter('url', index) as string };
	const fields = this.getNodeParameter('additionalFields', index, {}) as IDataObject;
	for (const key of [
		'browserWSEndpoint',
		'cookies',
		'content',
		'screenshot',
		'ttl',
		'waitForTimeout',
	])
		if (fields[key] !== undefined) body[key] = fields[key];
	for (const key of ['gotoOptions', 'waitForSelector', 'waitForFunction', 'waitForEvent']) {
		const value = parseJsonObject(fields[key], key);
		if (value) body[key] = value as IDataObject;
	}
	const qs: IDataObject = buildConnectionQuery(fields);
	for (const key of [
		'emulationOs',
		'emulatedDevice',
		'deviceType',
		'screen',
		'deviceScaleFactor',
		'deviceSlot',
		'replay',
		'solveCaptchas',
	])
		if (fields[key] !== undefined && fields[key] !== '') qs[key] = fields[key];
	const response = await browserlessApiRequest.call(this, 'POST', '/chromium/unblock', body, {
		qs,
	});
	return [{ json: response as IDataObject, pairedItem: { item: index } }];
}
