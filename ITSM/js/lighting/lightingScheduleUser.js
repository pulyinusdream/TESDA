window.lightingScheduleUser = {
    renderForm() {
        return window.lightingScheduleShared.render('user');
    },

    save() {
        window.lightingScheduleShared.save();
        alert('Success! The lighting system maintenance schedule has been submitted.');
    }
};
