const OPT = Symbol('optional');

type SchemaNode = Record<string, unknown> & { [OPT]?: true };

export const Type = {
	String: (opts: Record<string, unknown> = {}): SchemaNode => ({ type: 'string', ...opts }),
	Number: (opts: Record<string, unknown> = {}): SchemaNode => ({ type: 'number', ...opts }),
	Boolean: (opts: Record<string, unknown> = {}): SchemaNode => ({ type: 'boolean', ...opts }),
	Optional: (schema: SchemaNode): SchemaNode => ({ ...schema, [OPT]: true }),
	Object: (properties: Record<string, SchemaNode>): any => {
		const required: string[] = [];
		const cleanProps: Record<string, Record<string, unknown>> = {};
		for (const [k, v] of Object.entries(properties)) {
			if (!v[OPT]) required.push(k);
			const copy = { ...v };
			delete copy[OPT];
			cleanProps[k] = copy;
		}
		return required.length
			? { type: 'object', properties: cleanProps, required }
			: { type: 'object', properties: cleanProps };
	}
};
