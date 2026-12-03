import { NodeOperationError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';
/**
 * Turn a comma-separated string (or a list from an expression) into a list of
 * trimmed, non-empty strings.
 */
export function splitList(value: unknown): string[] {
	const entries = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
	return entries
		.filter((entry): entry is string => typeof entry === 'string')
		.map((entry) => entry.trim())
		.filter(Boolean);
}

/**
 * Parse a JSON field. Empty values return undefined, objects from expressions
 * pass through, and invalid JSON throws instead of being silently dropped.
 */
export function parseJsonField(node: INode, value: unknown, label: string): unknown {
	if (value === undefined || value === null) return undefined;
	if (typeof value !== 'string') return value;
	if (value.trim() === '') return undefined;
	try {
		return JSON.parse(value) as unknown;
	} catch {
		throw new NodeOperationError(node, `${label} must be valid JSON`);
	}
}

/** Parse a JSON field that must hold an object; returns undefined when empty. */
export function parseJsonObject(
	node: INode,
	value: unknown,
	label: string,
): Record<string, unknown> | undefined {
	const parsed = parseJsonField(node, value, label);
	if (parsed === undefined) return undefined;
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		throw new NodeOperationError(node, `${label} must be a JSON object`);
	}
	return Object.keys(parsed).length > 0 ? (parsed as Record<string, unknown>) : undefined;
}

/** Parse a JSON field that must hold an array; returns undefined when empty. */
export function parseJsonArray(node: INode, value: unknown, label: string): unknown[] | undefined {
	const parsed = parseJsonField(node, value, label);
	if (parsed === undefined) return undefined;
	if (!Array.isArray(parsed)) {
		throw new NodeOperationError(node, `${label} must be a JSON array`);
	}
	return parsed.length > 0 ? parsed : undefined;
}
