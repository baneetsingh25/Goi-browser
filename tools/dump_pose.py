import dnfile
from dncil.cil.body.reader import read_method_body_from_bytes
from dncil.clr.token import Token

pe = dnfile.dnPE('Getting.Over.It.with.Bennett.Foddy.v1.7/GettingOverIt_Data/Managed/Assembly-CSharp.dll')

tables = {
    0x01: ('TypeRef', pe.net.mdtables.TypeRef, lambda r: r.TypeName),
    0x02: ('TypeDef', pe.net.mdtables.TypeDef, lambda r: r.TypeName),
    0x04: ('Field', pe.net.mdtables.Field, lambda r: r.Name),
    0x06: ('MethodDef', pe.net.mdtables.MethodDef, lambda r: r.Name),
    0x0A: ('MemberRef', pe.net.mdtables.MemberRef, lambda r: f"{getattr(r.Class.row, 'Name', getattr(r.Class.row, 'TypeName', '')) if hasattr(r.Class, 'row') else ''}.{r.Name}"),
}

def resolve_token(arg):
    if isinstance(arg, Token):
        arg = int(arg.value)
    if not isinstance(arg, int):
        return arg
    table_id = (arg >> 24) & 0xFF
    rid = arg & 0x00FFFFFF
    if table_id in tables:
        tname, tbl, getter = tables[table_id]
        if tbl and 1 <= rid <= len(tbl):
            try:
                row = tbl[rid - 1]
                val = getter(row)
                return f"{tname}::{val}"
            except Exception as e:
                return f"{tname}[{rid}] ({e})"
    return f"tok(0x{arg:08X})"

with open('tools/pose_disasm.txt', 'w', encoding='utf-8') as out:
    for td in pe.net.mdtables.TypeDef:
        if td.TypeName == 'PoseControl':
            for m in td.MethodList:
                if m.row.Name in ('Awake', 'LateUpdate'):
                    out.write(f"=== {td.TypeName}.{m.row.Name} ===\n")
                    raw = pe.get_data(m.row.Rva, 8192)
                    body = read_method_body_from_bytes(raw)
                    for insn in body.instructions:
                        op = insn.mnemonic
                        arg = resolve_token(insn.operand)
                        out.write(f"  IL_{insn.offset:04x}: {op:15s} {str(arg) if arg is not None else ''}\n")
                    out.write("\n" + "="*50 + "\n\n")

print("Done dumping to tools/pose_disasm.txt")
