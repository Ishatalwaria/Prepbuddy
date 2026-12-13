/**
 * Row-level security for MongoDB.
 *
 * Postgres has row-level security policies; MongoDB does not. This plugin is the
 * equivalent guard: every query on an owner-scoped model MUST filter by the owner
 * field, or it throws. A route that forgets the ownership check therefore fails
 * loudly in tests instead of silently returning another user's data.
 *
 * The rare legitimate cross-user query (migrations, admin scripts) opts out with
 *   Model.find(filter).setOptions({ unscoped: true })
 */
const QUERY_OPS = [
	"countDocuments",
	"deleteMany",
	"deleteOne",
	"find",
	"findOne",
	"findOneAndDelete",
	"findOneAndReplace",
	"findOneAndUpdate",
	"replaceOne",
	"updateMany",
	"updateOne",
];

export class UnscopedQueryError extends Error {}

export const ownerScoped = (schema, { field }) => {
	schema.pre(QUERY_OPS, function enforceOwnerScope() {
		if (this.options?.unscoped) {
			delete this.options.unscoped; // don't pass our flag on to the driver
			return;
		}
		const filter = this.getFilter() || {};
		const value = filter[field];
		if (value === undefined || value === null) {
			throw new UnscopedQueryError(
				`Refusing unscoped ${this.op} on ${this.model.modelName}: filter must include "${field}".`
			);
		}
	});

	// Aggregations must start with a $match (or $vectorSearch filter) on the owner field.
	schema.pre("aggregate", function enforceAggregateScope() {
		if (this.options?.unscoped) {
			delete this.options.unscoped;
			return;
		}
		const [first] = this.pipeline();
		const filter = first?.$match || first?.$vectorSearch?.filter;
		if (!filter || filter[field] === undefined) {
			throw new UnscopedQueryError(`Refusing unscoped aggregate on ${this.model().modelName}: first stage must filter by "${field}".`);
		}
	});
};
