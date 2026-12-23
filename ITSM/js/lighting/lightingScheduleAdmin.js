window.lightingScheduleAdmin = {
    renderForm() {
        return window.lightingScheduleShared.render('admin');
    },

    save() {
        window.lightingScheduleShared.save();
        alert('Success! The lighting system maintenance schedule has been saved.');
    }
};