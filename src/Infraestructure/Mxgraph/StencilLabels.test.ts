import editorMx from "../../UI/MxGEditor/mxgraph";
import infraMx from "./mxgraph";
import MxgraphUtils from "./MxgraphUtils";
import { computeStencilLabel, KNOWN_LABEL_ATTRIBUTE, sanitizeStencil } from "./StencilLabels";

declare global {
  interface Window {
    stencilCodeRan?: string[];
  }
}

// mxGraph typings do not declare allowEval or evaluateAttribute.
const mx: any = editorMx;
const infra: any = infraMx;

const PAYLOAD = "function(shape){ window.stencilCodeRan.push('ran'); return 'injected'; }";

function parse(xml: string): Element {
  return mx.mxUtils.parseXml(xml).documentElement;
}

function shapeOf(attributes: Record<string, string>): any {
  const doc = mx.mxUtils.createXmlDocument();
  const value = doc.createElement("Element");
  for (const [name, content] of Object.entries(attributes)) {
    value.setAttribute(name, content);
  }
  return { state: { cell: { value } } };
}

function textNode(xml: string): Element {
  return parse(xml);
}

beforeEach(() => {
  window.stencilCodeRan = [];
});

describe("no text of a language shape is evaluated", () => {
  test("both mxGraph instances keep allowEval disabled on constructor and prototype", () => {
    expect(mx.mxStencil.allowEval).toBe(false);
    expect(mx.mxStencil.prototype.allowEval).toBe(false);
    expect(infra.mxStencil.allowEval).toBe(false);
    expect(infra.mxStencil.prototype.allowEval).toBe(false);
  });

  test("code in <image> and <text> of background and foreground is stripped and never executed", () => {
    const shape = parse(
      "<shape name='Trap' w='100' h='50'><background>" +
        `<image x='0' y='0' w='10' h='10'>${PAYLOAD}</image>` +
        `<text x='0' y='0'>${PAYLOAD}</text>` +
        "<rect x='0' y='0' w='100' h='50'/></background>" +
        `<foreground><fillstroke/><text x='1' y='1'>${PAYLOAD}</text></foreground></shape>`
    );
    MxgraphUtils.modifyShape(shape);
    const nodes = Array.from(shape.getElementsByTagName("*")).filter(
      (node) => node.nodeName === "text" || node.nodeName === "image"
    );
    expect(nodes).toHaveLength(3);
    for (const node of nodes) {
      expect(node.textContent).toBe("");
    }
    const stencil = new mx.mxStencil(shape);
    const cellShape = shapeOf({ Name: "A" });
    for (const node of nodes) {
      const attribute = node.nodeName === "text" ? "str" : "src";
      expect(stencil.evaluateAttribute(node, attribute, cellShape)).toBeNull();
    }
    expect(window.stencilCodeRan).toEqual([]);
  });

  test("code left in an unsanitized node is never executed", () => {
    const node = textNode(`<text x='0' y='0'>${PAYLOAD}</text>`);
    const stencil = new mx.mxStencil(parse("<shape><foreground/></shape>"));
    expect(stencil.evaluateTextAttribute(node, "str", shapeOf({}))).toBeNull();
    expect(window.stencilCodeRan).toEqual([]);
  });

  test("static attribute values are preserved as is", () => {
    const stencil = new mx.mxStencil(parse("<shape><foreground/></shape>"));
    expect(stencil.evaluateAttribute(textNode("<text str='Fixed'/>"), "str", shapeOf({}))).toBe("Fixed");
    expect(stencil.evaluateAttribute(textNode("<image src='a.png'/>"), "src", shapeOf({}))).toBe("a.png");
  });

  test("label attributes are treated as plain names, never interpolated into code", () => {
    const node = textNode(
      "<text propertyname=\"A'];window.stencilCodeRan.push('x');//,B\" format=\"{0}'+window.stencilCodeRan.push('y')+'{1}\"/>"
    );
    sanitizeStencil(node);
    expect(computeStencilLabel(node, shapeOf({ A: "1", B: "2" }))).toBeNull();
    expect(window.stencilCodeRan).toEqual([]);
  });
});

describe("stencil structure resilience", () => {
  test("a stencil starting with <connections> keeps its foreground labels", () => {
    const shape = parse(
      "<shape><connections><constraint x='0' y='0'/></connections><background><rect x='0' y='0' w='1' h='1'/></background>" +
        "<foreground><text propertyname='Name'>old code</text></foreground></shape>"
    );
    MxgraphUtils.modifyShape(shape);
    const text = shape.getElementsByTagName("text")[0];
    expect(text.textContent).toBe("");
    expect(computeStencilLabel(text, shapeOf({ Name: "Goal 1" }))).toBe("Goal 1");
  });

  test("a stencil with a single child does not throw", () => {
    expect(() => MxgraphUtils.modifyShape(parse("<shape><background/></shape>"))).not.toThrow();
  });
});

describe("labels computed from cell attributes", () => {
  test("one property", () => {
    const node = textNode("<text propertyname='Name' format='ignored {0}'/>");
    expect(computeStencilLabel(node, shapeOf({ Name: "Feature" }))).toBe("Feature");
    expect(computeStencilLabel(node, shapeOf({}))).toBeNull();
  });

  test("several properties with a format string", () => {
    const node = textNode("<text propertyname='Min, Max' format='[{0}..{1}]'/>");
    expect(computeStencilLabel(node, shapeOf({ Min: "1", Max: "{0}" }))).toBe("[1..{0}]");
    expect(computeStencilLabel(node, shapeOf({ Min: "1" }))).toBeNull();
  });

  test("several properties shown only for the matching linked value", () => {
    const node = textNode(
      "<text propertyname='Min,Max' format='({0}..{1})' linkedproperty='Type' linkedvalue='Range'/>"
    );
    expect(computeStencilLabel(node, shapeOf({ Min: "0", Max: "3", Type: "Range" }))).toBe("(0..3)");
    expect(computeStencilLabel(node, shapeOf({ Min: "0", Max: "3", Type: "Xor" }))).toBeNull();
  });

  test("dynamic properties", () => {
    const node = textNode("<text dynamicproperties='true'/>");
    const shape = shapeOf({
      uid: "1",
      Name: "N",
      label: "L",
      Cost: "5",
      Cost_typeDescription: "Integer",
      Unit: "Undefined",
      Unit_typeDescription: "String",
    });
    expect(computeStencilLabel(node, shape)).toBe("Cost: 5\r\nUnit: String");
  });

  test("missing cell or non-text node returns null", () => {
    expect(computeStencilLabel(textNode("<text propertyname='Name'/>"), {})).toBeNull();
    expect(computeStencilLabel(textNode("<image/>"), shapeOf({ Name: "A" }))).toBeNull();
  });
});

describe("known legacy label functions", () => {
  const known = (code: string, attributes: Record<string, string>) => {
    const node = textNode(`<text x='0' y='0'><![CDATA[${code}]]></text>`);
    sanitizeStencil(node);
    expect(node.getAttribute(KNOWN_LABEL_ATTRIBUTE)).not.toBeNull();
    expect(node.textContent).toBe("");
    return computeStencilLabel(node, shapeOf(attributes));
  };

  test("cardinality", () => {
    const code = `function(shape)
\t\t\t{
\t\t\t\tif(shape.state.cell.value.attributes['From'].value!="undefined" && shape.state.cell.value.attributes['To'].value!="undefined")
                                  return shape.state.cell.value.attributes['From'].value+":"+shape.state.cell.value.attributes['To'].value;
\t\t\t}`;
    expect(known(code, { From: "0", To: "n" })).toBe("0:n");
    expect(known(code, { From: "undefined", To: "n" })).toBeNull();
  });

  test("possible values", () => {
    const code = `function(shape) { if(shape.state.cell.value.attributes['PossibleValues'].value!="undefined") return "{"+shape.state.cell.value.attributes['PossibleValues'].value+"}"; }`;
    expect(known(code, { PossibleValues: "a,b" })).toBe("{a,b}");
  });

  test("identifier and version", () => {
    const code = `function(shape) { var res=""; if(shape.state.cell.value.attributes['Identifier'].value!="undefined") res+=shape.state.cell.value.attributes['Identifier'].value+" "; if(shape.state.cell.value.attributes['Version'].value!="undefined") res+="- "+shape.state.cell.value.attributes['Version'].value; return res; }`;
    expect(known(code, { Identifier: "R1", Version: "2" })).toBe("R1 - 2");
    expect(known(code, { Identifier: "undefined", Version: "2" })).toBe("- 2");
  });

  test("single attributes and type with priority", () => {
    const single = (name: string) => `function(shape) { return shape.state.cell.value.attributes['${name}'].value; }`;
    for (const name of ["Status", "StakeholderPriority", "Description", "Name"]) {
      expect(known(single(name), { [name]: "v-" + name })).toBe("v-" + name);
    }
    const typed = `function(shape) { return shape.state.cell.value.attributes['Type'].value+"-"+shape.state.cell.value.attributes['StakeholderPriority'].value; }`;
    expect(known(typed, { Type: "Security", StakeholderPriority: "High" })).toBe("Security-High");
  });

  test("unknown function yields no label and clears forged attribute", () => {
    const node = textNode("<text>function(shape) { return shape.state.cell.value.attributes['Other'].value; }</text>");
    node.setAttribute(KNOWN_LABEL_ATTRIBUTE, "toString");
    sanitizeStencil(node);
    expect(node.getAttribute(KNOWN_LABEL_ATTRIBUTE)).toBeNull();
    expect(computeStencilLabel(node, shapeOf({ Other: "x" }))).toBeNull();
  });
});
