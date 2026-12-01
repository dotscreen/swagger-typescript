import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { generate } from "../lib/index.mjs";
import { inlineDeepRefs } from "../lib/utilities/inlineDeepRefs.mjs";
import { cleanOutputDir } from "./main/utils.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const outputDir = "./__tests__/outputs/deep-ref";
const kotlinOutputDir = "./__tests__/outputs/kotlin-deep-ref";

// YAML on purpose: the generator must accept YAML entry files as well as JSON.
const openApiYaml = `
openapi: 3.0.3
info:
  title: Deep ref test
  version: 1.0.0
paths:
  /airings:
    get:
      parameters:
        - name: size
          in: query
          schema:
            $ref: "#/components/schemas/SegmentSize"
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/SegmentAiring"
components:
  schemas:
    SegmentSize:
      type: integer
      enum: [6, 8, 12, 24]
    Airing:
      type: object
      required: [start, title]
      properties:
        start:
          type: string
          pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$"
          description: Display start.
        title:
          type: array
          items:
            type: string
        ratingSystem:
          type: string
          enum: [CSA, FSK]
        channel:
          $ref: "#/components/schemas/Channel"
    Channel:
      type: object
      properties:
        id:
          type: integer
    SegmentAiring:
      type: object
      required: [start, title]
      properties:
        start:
          $ref: "#/components/schemas/Airing/properties/start"
        title:
          $ref: "#/components/schemas/Airing/properties/title"
        ratingSystem:
          $ref: "#/components/schemas/Airing/properties/ratingSystem"
        channel:
          $ref: "#/components/schemas/Airing/properties/channel"
        firstTitle:
          $ref: "#/components/schemas/Airing/properties/title/items"
`;

const writeSpec = async (dir) => {
  await fs.mkdir(path.join(rootDir, dir), { recursive: true });
  const specPath = path.join(rootDir, dir, "openapi.yaml");
  await fs.writeFile(specPath, openApiYaml);
  return specPath;
};

describe("$ref pointing inside a component", () => {
  afterEach(async () => {
    await cleanOutputDir(outputDir);
    await cleanOutputDir(kotlinOutputDir);
  });

  test("resolves to the target property type in TypeScript", async () => {
    const url = await writeSpec(outputDir);
    await generate({ url, dir: outputDir, language: "typescript" });

    const types = await fs.readFile(path.join(outputDir, "types.ts"), "utf8");
    const segmentAiring = types.slice(
      types.indexOf("export interface SegmentAiring"),
    );

    expect(segmentAiring).toMatch(/\bstart: string;/);
    expect(segmentAiring).toMatch(/\btitle: string\[\];/);
    expect(segmentAiring).toMatch(/\bratingSystem\?: "CSA" \| "FSK";/);
    expect(segmentAiring).toMatch(/\bchannel\?: Channel;/);
    expect(segmentAiring).toMatch(/\bfirstTitle\?: string;/);
    expect(types).not.toMatch(/:\s*(Start|Title|RatingSystem|Items)\b/);
  });

  test("emits a numeric enum as a union of literals", async () => {
    const url = await writeSpec(outputDir);
    await generate({ url, dir: outputDir, language: "typescript" });

    const types = await fs.readFile(path.join(outputDir, "types.ts"), "utf8");
    expect(types).toContain("export type SegmentSize = 6 | 8 | 12 | 24;");
  });

  test("resolves to the target property type in Kotlin", async () => {
    const url = await writeSpec(kotlinOutputDir);
    await generate({
      url,
      dir: kotlinOutputDir,
      language: "kotlin",
      kotlinPackage: "com.example.deepref",
    });

    const files = await fs.readdir(kotlinOutputDir);
    const contents = (
      await Promise.all(
        files
          .filter((file) => file.endsWith(".kt"))
          .map((file) => fs.readFile(path.join(kotlinOutputDir, file), "utf8")),
      )
    ).join("\n");

    expect(contents).toContain("SegmentAiring");
    expect(contents).not.toMatch(/:\s*(Start|Title|RatingSystem)\??\b/);
  });
});

describe("inlineDeepRefs", () => {
  test("keeps component refs, inlines deep refs and leaves the input untouched", () => {
    const input = {
      openapi: "3.0.0",
      components: {
        schemas: {
          A: {
            type: "object",
            properties: {
              x: { type: "string", description: "from A" },
              b: { $ref: "#/components/schemas/B" },
            },
          },
          B: {
            type: "object",
            properties: {
              x: {
                $ref: "#/components/schemas/A/properties/x",
                description: "own",
              },
              b: { $ref: "#/components/schemas/A/properties/b" },
            },
          },
        },
      },
    };
    const snapshot = JSON.stringify(input);

    const output = inlineDeepRefs(input);

    expect(JSON.stringify(input)).toBe(snapshot);
    expect(output.components.schemas.B.properties.x).toEqual({
      type: "string",
      description: "own",
    });
    expect(output.components.schemas.B.properties.b).toEqual({
      $ref: "#/components/schemas/B",
    });
    expect(output.components.schemas.A.properties.b).toEqual({
      $ref: "#/components/schemas/B",
    });
  });

  test("does not loop on a circular deep ref", () => {
    const input = {
      openapi: "3.0.0",
      components: {
        schemas: {
          A: {
            type: "object",
            properties: {
              self: { $ref: "#/components/schemas/A/properties/self" },
            },
          },
        },
      },
    };

    expect(() => inlineDeepRefs(input)).not.toThrow();
  });
});
