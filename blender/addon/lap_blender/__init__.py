"""LAP for Blender: any AI assistant changes the open scene with one link. Preview first, then apply.

The add-on is a LAP provider on http://127.0.0.1:8795. An assistant reads the public guide
(https://linkactionprotocol.com/blender/llms.txt) and writes a link; opening it shows rendered before and
after images; the person clicks Apply. Links carry declared operations only, never Python code.
"""
import webbrowser

import bpy

from . import engine, server

bl_info = {
    'name': 'LAP for Blender',
    'author': 'Hoang Phan',
    'version': (1, 1, 0),
    'blender': (4, 2, 0),
    'location': 'View3D > Sidebar > LAP',
    'description': 'Any AI assistant changes your scene with one link: preview, then apply',
    'doc_url': 'https://linkactionprotocol.com/blender',
    'category': 'Interface',
}


def _prefs():
    addon = bpy.context.preferences.addons.get(__package__)
    return addon.preferences if addon else None


class LAP_Preferences(bpy.types.AddonPreferences):
    bl_idname = __package__

    port: bpy.props.IntProperty(name='Port', default=engine.SPEC['port'], min=1024, max=65535,
                                description='Links from assistants use this port; keep 8795 unless it is taken')
    autostart: bpy.props.BoolProperty(name='Start with Blender', default=True)
    preview_engine: bpy.props.EnumProperty(
        name='Preview render', default='CYCLES',
        items=[('CYCLES', 'Cycles (realistic, a few seconds)', ''), ('BLENDER_WORKBENCH', 'Workbench (instant, flat)', ''),
               ('BLENDER_EEVEE', 'EEVEE', '')])
    preview_samples: bpy.props.IntProperty(name='Samples', default=24, min=4, max=256)

    def draw(self, context):
        col = self.layout.column()
        col.prop(self, 'port')
        col.prop(self, 'autostart')
        col.prop(self, 'preview_engine')
        col.prop(self, 'preview_samples')


def _start():
    p = _prefs()
    server.start(port=p.port if p else engine.SPEC['port'], engine_name=p.preview_engine if p else 'CYCLES',
                 samples=p.preview_samples if p else 24)


class LAP_OT_start(bpy.types.Operator):
    bl_idname = 'lap.start'
    bl_label = 'Start LAP'
    bl_description = 'Listen for links on this computer (127.0.0.1)'

    def execute(self, context):
        server.stop()
        _start()
        if server.STATE and server.STATE.error:
            self.report({'ERROR'}, server.STATE.error)
            return {'CANCELLED'}
        return {'FINISHED'}


class LAP_OT_stop(bpy.types.Operator):
    bl_idname = 'lap.stop'
    bl_label = 'Stop LAP'

    def execute(self, context):
        server.stop()
        return {'FINISHED'}


class LAP_OT_copy_scene(bpy.types.Operator):
    bl_idname = 'lap.copy_scene'
    bl_label = 'Copy scene for AI'
    bl_description = 'Copy a ready prompt with the scene (object names, positions, sizes) to paste into any AI chat'

    def execute(self, context):
        from . import pages
        lang = 'vi' if bpy.app.translations.locale.startswith('vi') else 'en'
        base = server.STATE.base if server.running() else f'http://127.0.0.1:{engine.SPEC["port"]}'

        class _S:
            pass
        s = _S()
        s.base = base
        context.window_manager.clipboard = pages.prompt_text(s, lang, engine.summary(context.scene))
        self.report({'INFO'}, 'Copied. Paste it into your AI chat and say what you want.')
        return {'FINISHED'}


class LAP_OT_open(bpy.types.Operator):
    bl_idname = 'lap.open'
    bl_label = 'Open in browser'

    def execute(self, context):
        webbrowser.open(server.STATE.base + '/' if server.running() else 'https://linkactionprotocol.com/blender')
        return {'FINISHED'}


class LAP_OT_undo(bpy.types.Operator):
    bl_idname = 'lap.undo'
    bl_label = 'Undo'
    bl_description = 'Take this change back'
    receipt: bpy.props.StringProperty()

    def execute(self, context):
        missed = server.undo_receipt(self.receipt) if server.STATE else []
        if missed:
            self.report({'WARNING'}, 'Could not restore: ' + ', '.join(missed))
        return {'FINISHED'}


class LAP_Grant(bpy.types.PropertyGroup):
    minutes: bpy.props.IntProperty(name='Minutes', default=15, min=1, max=240)
    applies: bpy.props.IntProperty(name='Applies', default=30, min=1, max=1000)
    code: bpy.props.BoolProperty(name='Python code', default=False, description='Let the agent run Python with its changes')
    delete: bpy.props.BoolProperty(name='Delete objects', default=False)


def _grant_text(g):
    import time
    lines = [
        'LAP for Blender grant. You may apply changes directly, within these limits:',
        f'POST {server.STATE.base}/apply  Header: Authorization: Bearer {g["key"]}',
        'Body (JSON or form): ops=..., title=..., scene=new' + (', code=...' if g['code'] else ''),
        f'Valid for {round((g["until"] - time.time()) / 60)} minutes, {g["left"]} applies'
        + (', Python code allowed' if g['code'] else ', no code') + (', deleting allowed' if g['delete'] else ', no deleting') + '.',
        f'Check first with GET {server.STATE.base}/edit?ops=...&lap=json ; every apply returns a receipt with an undo URL.',
        f'Guide: {server.STATE.base}/llms.txt',
    ]
    return '\n'.join(lines)


class LAP_OT_grant(bpy.types.Operator):
    bl_idname = 'lap.grant'
    bl_label = 'Let an agent apply'
    bl_description = 'Create a time-boxed key that lets an agent on this computer (Claude Code...) apply changes without clicking. The key is copied'

    def execute(self, context):
        if not server.running():
            self.report({'ERROR'}, 'Start LAP first')
            return {'CANCELLED'}
        o = context.window_manager.lap_grant
        g = server.create_grant(o.minutes, o.applies, o.code, o.delete)
        context.window_manager.clipboard = _grant_text(g)
        self.report({'INFO'}, 'Grant created and copied: paste it to your agent.')
        return {'FINISHED'}


class LAP_OT_grant_copy(bpy.types.Operator):
    bl_idname = 'lap.grant_copy'
    bl_label = 'Copy for agent'

    def execute(self, context):
        if server.STATE and server.STATE.grant_live():
            context.window_manager.clipboard = _grant_text(server.STATE.grant)
        return {'FINISHED'}


class LAP_OT_revoke(bpy.types.Operator):
    bl_idname = 'lap.revoke'
    bl_label = 'Revoke'
    bl_description = 'The key stops working at once'

    def execute(self, context):
        server.revoke_grant()
        return {'FINISHED'}


class LAP_OT_allow_code(bpy.types.Operator):
    bl_idname = 'lap.allow_code'
    bl_label = 'Allow code from links'
    bl_description = 'For 15 minutes, links may carry Python code. It runs only when you click Apply, after you read it'
    off: bpy.props.BoolProperty(default=False)

    def execute(self, context):
        if server.STATE:
            server.allow_code(0 if self.off else 15)
        return {'FINISHED'}


class LAP_PT_panel(bpy.types.Panel):
    bl_label = 'LAP'
    bl_idname = 'LAP_PT_panel'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'LAP'

    def draw(self, context):
        layout = self.layout
        st = server.STATE
        col = layout.column(align=True)
        if server.running():
            col.label(text=f'Listening: {st.base}', icon='LINKED')
            row = col.row(align=True)
            row.operator('lap.open', icon='URL')
            row.operator('lap.stop', text='', icon='PAUSE')
        else:
            if st and st.error:
                col.label(text=st.error, icon='ERROR')
            col.operator('lap.start', icon='PLAY')
        layout.operator('lap.copy_scene', icon='COPYDOWN')
        if server.running():
            import time
            box = layout.box()
            box.label(text='Agent on this computer', icon='CONSOLE')
            if st.grant_live():
                g = st.grant
                box.label(text=f'Allowed: {round((g["until"] - time.time()) / 60)} min, {g["left"]} applies' + (', code' if g['code'] else ''))
                row = box.row(align=True)
                row.operator('lap.grant_copy', icon='COPYDOWN')
                row.operator('lap.revoke', icon='CANCEL')
            else:
                o = context.window_manager.lap_grant
                row = box.row(align=True)
                row.prop(o, 'minutes')
                row.prop(o, 'applies')
                row = box.row(align=True)
                row.prop(o, 'code')
                row.prop(o, 'delete')
                box.operator('lap.grant', icon='UNLOCKED')
            if st.code_ok_on_page():
                layout.operator('lap.allow_code', text=f'Code allowed ({round((st.code_until - time.time()) / 60)} min): stop', icon='CANCEL').off = True
            else:
                layout.operator('lap.allow_code', icon='SCRIPT')
        if st and st.order:
            box = layout.box()
            box.label(text='Recent changes')
            for rid in st.order[:5]:
                r = st.receipts[rid]
                row = box.row()
                label = r['title'] or (r['steps_en'][0] if r['steps_en'] else rid)
                row.label(text=label[:40], icon='CHECKMARK' if r['status'] == 'applied' else 'LOOP_BACK')
                if r['status'] == 'applied':
                    row.operator('lap.undo', text='', icon='LOOP_BACK').receipt = rid


CLASSES = (LAP_Preferences, LAP_Grant, LAP_OT_start, LAP_OT_stop, LAP_OT_copy_scene, LAP_OT_open, LAP_OT_undo,
           LAP_OT_grant, LAP_OT_grant_copy, LAP_OT_revoke, LAP_OT_allow_code, LAP_PT_panel)


def _autostart():
    p = _prefs()
    if (p is None or p.autostart) and not server.running() and not bpy.app.background:
        _start()
    return None


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.WindowManager.lap_grant = bpy.props.PointerProperty(type=LAP_Grant)
    # persistent: Blender drops ordinary timers when it opens a .blend file right after start-up.
    bpy.app.timers.register(_autostart, first_interval=1.0, persistent=True)


def unregister():
    server.stop()
    del bpy.types.WindowManager.lap_grant
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)
