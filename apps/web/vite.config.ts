import { defineConfig } from "vite-plus";

// Vite+ formats, lints, type-checks and tests. Next.js still builds and serves the app.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  fmt: { printWidth: 120, ignorePatterns: [".next/**", "drizzle/**", "next-env.d.ts"] },
  lint: {
    ignorePatterns: [".next/**", "next-env.d.ts"],
    plugins: ["eslint", "typescript", "unicorn", "oxc", "import", "react", "nextjs", "jsx-a11y"],
    categories: { correctness: "error" },
    options: { typeAware: true, typeCheck: true },
    rules: {
      "react/rules-of-hooks": "error",
      "typescript/no-explicit-any": "error",
      // Base UI headings get their content from the parent: <CardTitle render={<h2 />}>Text</CardTitle>
      "jsx-a11y/heading-has-content": "off",
      "jsx-a11y/control-has-associated-label": "off", // the same for <Button render={<a />}>Text</Button>
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^\\.\\./", message: "Use an alias from tsconfig.json: @components/…, @lib/…" }] },
      ],
    },
  },
  test: { include: ["tests/**/*.test.ts"], setupFiles: ["./tests/setup.ts"], fileParallelism: false },
});
