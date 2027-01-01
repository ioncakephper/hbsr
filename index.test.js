const { render, render_template, render_template_async } = require("./index");
const fs = require("fs");
const path = require("path");

// Mock the fs module to control file system interactions
jest.mock("fs", () => ({
  readFileSync: jest.fn(),
  promises: { readFile: jest.fn() },
}));

describe("render", () => {
  it("should render a simple template", () => {
    const source = "Hello, {{name}}!";
    const data = { name: "World" };
    const result = render(source, data);
    expect(result).toBe("Hello, World!");
  });

  it("should handle missing data", () => {
    const source = "Hello, {{name}}!";
    const result = render(source, {});
    expect(result).toBe("Hello, !");
  });

  it("should throw an error for invalid source", () => {
    expect(() => render()).toThrow("Invalid template source");
    expect(() => render("")).toThrow("Invalid template source");
    expect(() => render(" ")).toThrow("Invalid template source");
    expect(() => render(123)).toThrow("Invalid template source");
  });

  it("should throw an error for invalid data", () => {
    expect(() => render("{{name}}", null)).toThrow(
      "Invalid data: must be an object"
    );
    expect(() => render("{{name}}", "string")).toThrow(
      "Invalid data: must be an object"
    );
  });

  it("should throw an error for invalid options", () => {
    expect(() => render("{{name}}", {}, null)).toThrow(
      "Invalid options: must be an object"
    );
    expect(() => render("{{name}}", {}, "string")).toThrow(
      "Invalid options: must be an object"
    );
  });

  it("should correctly handle execution options", () => {
    const source = "Hello, {{name}}!";
    const data = { name: "World" };
    // This test ensures the code path for execOptions is covered.
    const execOptions = { noEscape: true };
    const result = render(source, data, execOptions);
    expect(result).toBe("Hello, World!");
  });

  it("should wrap Handlebars errors in a TemplateRenderError", () => {
    const source = "Hello, {{#if}}!"; // Malformed Handlebars syntax
    expect(() => render(source, {})).toThrow("Error rendering template");
  });

  it("should wrap Handlebars runtime errors in a TemplateRenderError", () => {
    const source = "Hello, {{missingHelper name}}!";
    const data = { name: "World" };
    // This should throw because 'missingHelper' is not a registered Handlebars helper.
    expect(() => render(source, data)).toThrow("Error rendering template");
  });
});

describe("render_template", () => {
  it("should render a template from a file", () => {
    const basename = "test_template";
    const data = { name: "World" };
    const templatePath = path.join(__dirname, "__mocks__"); // Path to your mock templates
    const options = { template_path: templatePath, template_extension: ".hbs" };

    // Mock the file read operation
    fs.readFileSync.mockReturnValue("Hello, {{name}}!");

    const result = render_template(basename, data, options);
    expect(result).toBe("Hello, World!");
    expect(fs.readFileSync).toHaveBeenCalledWith(
      path.join(templatePath, basename + ".hbs"),
      "utf8"
    );
  });

  it("should throw an error if template file is not found", () => {
    const basename = "non_existent_template";
    const data = { name: "World" };
    const options = { template_path: "templates", template_extension: ".hbs" };
    fs.readFileSync.mockImplementation(() => {
      const err = new Error("File not found");
      err.code = "ENOENT";
      throw err;
    });
    expect(() => {
      render_template(basename, data, options);
    }).toThrowError(
      `Template file not found: ${path.resolve(
        options.template_path,
        basename + options.template_extension
      )}`
    );
  });

  it("should throw an error if basename is not string", () => {
    const basename = 12;
    const data = { name: "World" };
    const options = { template_path: "templates", template_extension: ".hbs" };

    expect(() => render_template(basename, data, options)).toThrowError(
      "Invalid basename: must be a non-empty string"
    );
  });

  it("should throw an error if options is not object", () => {
    const basename = "template";
    const data = { name: "World" };
    const options = null;

    expect(() => render_template(basename, data, options)).toThrowError(
      "Invalid options: must be an object"
    );
  });

  it("should throw an error if read file throws error", () => {
    const basename = "test_template";
    const data = { name: "World" };
    const templatePath = path.join(__dirname, "__mocks__"); // Path to your mock templates
    const options = { template_path: templatePath, template_extension: ".hbs" };
    fs.readFileSync.mockImplementation(() => {
      throw new Error("some error");
    });

    expect(async () =>
      render_template(basename, data, options)
    ).rejects.toThrowError("Error reading template file: some error");
  });

  it("should use default options when none are provided", () => {
    const basename = "default_template";
    const data = { name: "User" };

    fs.readFileSync.mockReturnValue("Hello from default, {{name}}!");

    // Call without the options argument to test fallback to defaults
    const result = render_template(basename, data);

    expect(result).toBe("Hello from default, User!");
    const expectedPath = path.resolve("templates", basename + ".hbs");
    expect(fs.readFileSync).toHaveBeenCalledWith(expectedPath, "utf8");
  });
});

describe("render_template_async", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reads the default template asynchronously and renders it", async () => {
    fs.promises.readFile.mockResolvedValueOnce("Hello, {{name}}!");

    await expect(
      render_template_async("letter", { name: "Ada" }),
    ).resolves.toBe("Hello, Ada!");
    expect(fs.promises.readFile).toHaveBeenCalledWith(
      path.resolve("templates", "letter.hbs"),
      "utf8",
    );
    expect(fs.readFileSync).not.toHaveBeenCalled();
  });

  it("uses custom paths and extensions", async () => {
    const options = { template_path: "views", template_extension: ".html" };
    fs.promises.readFile.mockResolvedValueOnce("{{greeting}}");

    await expect(
      render_template_async("home", { greeting: "Hello" }, options),
    ).resolves.toBe("Hello");
    expect(fs.promises.readFile).toHaveBeenCalledWith(
      path.resolve("views", "home.html"),
      "utf8",
    );
  });

  it("rejects invalid arguments before reading a file", async () => {
    await expect(render_template_async("  ")).rejects.toThrow(
      "Invalid basename",
    );
    await expect(render_template_async("home", {}, null)).rejects.toThrow(
      "Invalid options",
    );
    expect(fs.promises.readFile).not.toHaveBeenCalled();
  });

  it("identifies the missing template", async () => {
    fs.promises.readFile.mockRejectedValueOnce({ code: "ENOENT" });
    await expect(render_template_async("missing")).rejects.toThrow(
      `Template file not found: ${path.resolve("templates", "missing.hbs")}`,
    );
  });

  it("reports other read failures", async () => {
    fs.promises.readFile.mockRejectedValueOnce(new Error("read failed"));
    await expect(render_template_async("home")).rejects.toThrow(
      "Error reading template file: read failed",
    );
  });

  it("preserves rendering errors after the file has been read", async () => {
    fs.promises.readFile.mockResolvedValueOnce("{{name}}");
    await expect(render_template_async("home", null)).rejects.toMatchObject({
      code: "INVALID_DATA",
    });
  });
});
