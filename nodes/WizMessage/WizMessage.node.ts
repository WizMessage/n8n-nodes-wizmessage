import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodeListSearchResult,
	type INodePropertyOptions,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

import { getJson, getList, nextPage } from '../shared/transport';
import { properties } from './descriptions';
import { runOperation } from './operations';

export class WizMessage implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'WizMessage',
		name: 'wizMessage',
		icon: {
			light: 'file:../../icons/wizmessage.svg',
			dark: 'file:../../icons/wizmessage.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send WhatsApp messages and templates with WizMessage',
		defaults: { name: 'WizMessage' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'wizMessageApi', required: true }],
		properties,
	};

	methods = {
		listSearch: {
			async searchTemplates(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const page = await getJson.call(this, '/templates', {
					limit: 100,
					...(paginationToken && { after: paginationToken }),
				});
				const names = ((page.templates as IDataObject[]) ?? [])
					.filter(({ status }) => status === 'APPROVED')
					.map(({ name }) => String(name))
					.filter((name) => name.includes((filter ?? '').trim().toLowerCase()));
				return {
					// One entry for each name: a template has the same name in every language.
					results: [...new Set(names)].map((name) => ({ name, value: name })),
					paginationToken: nextPage(page),
				};
			},
		},
		loadOptions: {
			async getTemplateLanguages(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const name = this.getCurrentNodeParameter('template', { extractValue: true });
				if (!name) return [];
				const templates = await getList.call(this, 'templates');
				return templates
					.filter((template) => template.name === name && template.status === 'APPROVED')
					.map(({ language }) => ({ name: String(language), value: String(language) }));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const returnData: INodeExecutionData[] = [];
		for (let i = 0; i < this.getInputData().length; i++) {
			try {
				returnData.push(...(await runOperation.call(this, i)));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [returnData];
	}
}
