import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { browserlessApiRequest } from '../../shared/transport';
import { parseJsonObject } from '../../shared/utils';

export async function execute(
	this: IExecuteFunctions,
	index: number,
): Promise<INodeExecutionData[]> {
	const operation = this.getNodeParameter('operation', index) as string;
	let response: object;
	if (operation === 'scraperList')
		response = await browserlessApiRequest.call(this, 'GET', '/scrapers');
	else {
		const scraper = (this.getNodeParameter('scraper', index) as string).trim();
		const api = (this.getNodeParameter('scraperApi', index) as string).trim();
		if (!scraper || !api)
			throw new NodeOperationError(this.getNode(), 'Scraper and Scraper API are required', {
				itemIndex: index,
			});
		const fields = this.getNodeParameter('additionalFields', index, {}) as IDataObject;
		const body: IDataObject = {};
		if (fields.url) body.url = fields.url;
		const params = parseJsonObject(this.getNode(), fields.params, 'Parameters');
		if (params) body.params = params as IDataObject;
		response = await browserlessApiRequest.call(
			this,
			'POST',
			`/scrapers/${encodeURIComponent(scraper)}/${encodeURIComponent(api)}`,
			body,
			{ qs: fields.timeout !== undefined ? { timeout: fields.timeout } : {} },
		);
	}
	return [{ json: response as IDataObject, pairedItem: { item: index } }];
}
