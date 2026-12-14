/**
 * Tool arguments the agent sends to the CheckSiteHealth tool.
 *
 * Defined with Zod and exported as JSON Schema; the manifest references the
 * compiled default export. The descriptions are read by the model, so they
 * double as extraction instructions. The component re-validates everything in
 * services/normalizeProps, because the model can still send bad values.
 */
import { z } from 'zod';

const propertiesSchema = z.object({
  scope: z
    .enum(['mine', 'followed', 'site'])
    .optional()
    .describe(
      '"mine" for the sites the user owns ("my sites", or when no site is named); ' +
        '"followed" for "sites I follow"; "site" when one site is named by title or URL. Default: mine.'
    ),
  site: z
    .string()
    .optional()
    .describe('Site title or full site URL, only when scope is "site". Example: "Marketing" or "https://contoso.sharepoint.com/sites/hr".'),
  checks: z
    .array(z.enum(['ownership', 'inactivity', 'storage', 'externalSharing', 'staleContent', 'largeFiles', 'sensitivityLabel']))
    .optional()
    .describe(
      'Only when the request is about specific problems; omit to run all checks. ' +
        'Guest/external sharing or oversharing -> externalSharing; not enough owners -> ownership; ' +
        'running out of space -> storage; old files or cleanup -> staleContent and largeFiles; ' +
        'inactive or unused sites -> inactivity; labels -> sensitivityLabel.'
    ),
  minStatus: z
    .enum(['healthy', 'attention', 'atRisk'])
    .optional()
    .describe('"attention" for "only the problems" or "sites with issues"; "atRisk" for "at risk" or "the worst". Omit otherwise.'),
  layout: z.enum(['table', 'cards']).optional().describe('"cards" when the user asks for cards; otherwise omit (table).')
});

export type ISiteHealthCopilotComponentProperties = z.infer<typeof propertiesSchema>;

export default z.toJSONSchema(propertiesSchema, { target: 'draft-7' });
